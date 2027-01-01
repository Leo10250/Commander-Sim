# 两个人都能改变这个王国吗？

**《军团统帅》双人版设计评审 · [PR #4](https://github.com/Leo10250/Commander-Sim/pull/4) 与 [PR #5](https://github.com/Leo10250/Commander-Sim/pull/5)**

**我建议沿着这个方向继续做。** 你们的试玩说明，经营领地本身就能成为一名玩家愿意留下来的理由。一个人帮铁匠在灰木村争取到建设机会，另一个人把武器托付给立过功的士兵，让他带队护送物资。两人都能改变下一次出征的条件。

我担心三件事。有些补给需要反复下同一道命令。有些共同决策在一人不知情时已经落定。有些原本要在冒险中发现的能力，开局后不久就能从菜单直接取得。这三点都可以修，同时保留采集、农庄、任务和建筑升级的乐趣。

> **我会这样解释第 4 条原则。** 想亲手经营的人，应该有值得钻研的事。想把事情交出去的人，应该能放心离开。最好的检验是，两个人一起出门冒险，回家时还有没有值得关心的新变化？

## 先分清两个版本

评审从 [8.8 的共同起点](https://github.com/Leo10250/Commander-Sim/commit/61bc50eb1af6c19e26a2b5228fc0c73ade73f159) 比到 [#4 合入后](https://github.com/Leo10250/Commander-Sim/commit/961a0ec83ce3caad365963c6886a4254bf16e58b)，再检查 [#5 合入后的版本](https://github.com/Leo10250/Commander-Sim/commit/ce25bf164295e0094856f72969289770562a8779)。双人版继承了 8.8 已有的山隘老兵经历。本地后来扩展的 **7.3 与 9.x** 实验有各自的进度。我没有把本地战团的世代传承、阵亡纪念和敌军换帅史算进双人版。

| 变化 | 在游戏中意味着什么 |
| --- | --- |
| **#4 · 两位统帅** | 用双人战役取代旧的双人守关。共治共享领土、仓库、国库、建设队列、立国传统和兵额。分国可结盟或敌对。两人都有自己的军令、行囊、装备、成长和家庭。一个人打开菜单时，另一人和世界照常行动。[房间规则](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/README.md#two-players) |
| **#4 · 聚落与人** | 8.8 已经有居民自发建设、队长、传承和贸易。新增的委托可以影响下一处建设，救回的专才能留下工作。家庭能带来手艺、收入或援军，长大的子女可任总督。建筑可排队、升级和分支，农庄可自行生产。[居民与家人](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/people.ts) · [城建](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/estateRules.ts#L22-L36) |
| **#4 · 地图与战争** | 守住产地能持续获得物资。缺货可自采、购买、派人或请求商车。可以劫掠外商、应对索赔，或派老兵护送己方货物。英雄增加技能投资，部队有战功加成和服役记录。击败敌方 AI 后，敌军解散，城镇独立，世界继续。[产地](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/siteYield.ts#L7-L56) · [技能](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/talents.ts#L4-L31) · [战后世界](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/aftermath.ts#L4-L60) |
| **#4 · 操作与延续** | 整合 F 交互，增加装备和行动对比、失败反馈、奖励提示、倒地与重生指引，并扩展触屏、中英文、局域网和离线支持。单人存档可备份迁移，联机仍依赖本次房间。[操作](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/README.md#controls) · [存档资格](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/campaignSave.ts#L24-L26) |
| **#5 · 归属与反馈** | 修正分国训练、伤亡警报、荣誉、救援和改装归属，保留两人的号角攻击。修正首城重叠、征兵和拆建预览、侦察失去视野后的情报及小屏遮挡。另加回归检查、分支预览发布和存档隔离。[训练规则](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/doctrine.ts#L235-L261) · [号角结算](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/sorties.ts#L437-L465) · [发布流程](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/.github/workflows/regression.yml#L102-L131) |

**#5 对设计很重要。** 在同一时刻各带十人选择文明，工业一方能得到两名骑士和两名火枪手，奥术一方得到三名法师和一名治疗师。共治二十人仍按同一国家计算，案例中合计转训七人。另一个双窗口测试中，两人几乎同时吹号，身边分别有四种和五种专兵，两个目标各受到 178 和 200 点伤害。只有结果能归到各自的行动上，玩家才会相信自己的选择有用。[文明用例](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/kingdom-doctrine.test.ts#L48-L82) · [同时吹号](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/kingdom-room.spec.ts#L212-L293)

## 六条原则逐项判断

| 原则 | 判断 | 最能说明问题的细节 |
| --- | --- | --- |
| 1. 选之前能理解 | 明显改善，共治有漏洞 | 鹰眼塔优先攻击高生命目标，连弩塔最多打三个。预览和战斗行为一致。但同城两个人都可能看到自己能决定下一项建设。[建筑说明](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/estateText.ts#L12-L22) · [实际索敌](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/townWorks.ts#L189-L212) |
| 2. 选之后能感到变化 | 进步最大 | 交付能变成一座日后持续供应日钢的军械坊。劫掠若被目击，即使没拿到货也可能被追讨。少数委托只有奖励，世界没履行剧情承诺。[索赔和追兵](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/reprisals.ts#L17-L70) |
| 3. 失败后知道下一步 | 常见操作很好，跨玩家事件仍有缺口 | 缺心木能直接打开对应物资、标树、出门找，再返回委托人。分国时，盟友替你杀光第一波敌人却可能让山门战悄悄重置。[缺料指引](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/estates.spec.ts#L108-L118) · [委托返程](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/people.spec.ts#L115-L154) |
| 4. 重复工作交给世界 | 农庄符合，补给与增援只做到一半 | 居民会种植、收获、喂鸡、收蛋。派人取货仍按一份下令。联机有自动练兵，缺少单人那条保留驻军又持续派出余兵的命令。 |
| 5. 保留探索和神秘感 | 王冠做得好，工坊偏离最明显 | 王冠先说你能做什么，后续能力逐步揭露。工坊却从第一座城起就能改训全部十二种专兵，削弱了“我的城怎么学到这门手艺”的故事。 |
| 6. 这是我创造的故事 | 单局更强，跨晚最弱 | 精锐可带队护航，居民会记住谁送过什么，胜利后可以回家。两个人退出房间后，无法再回到这一局的家。 |

## 最值得保留的三段经历

### 在镇上做的事，后来成了镇上的能力

灰木村缺什么，会影响居民要什么。难民抵达且缺粮时优先要月果，守城后缺木时优先要心木。接单时物品就定下来了，半路来了一辆商车也不会偷偷换题。若交付时仓满，物资和任务都会保留。[委托生成](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/peopleRules.ts#L109-L136) · [库存变化用例](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/people.test.ts#L317-L347)

假如你帮的是本地铁匠，城里尚无在建或已获优先权的项目，还有合适的空位，交付就能让军械坊优先。遇袭时居民先避险，安全后才动工。已有工程时，后续交付可以让正在施工的项目最多提前 45 秒。军械坊落成后，安全且有库容时每两分半供应一份日钢。[完整建设用例](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/people.test.ts#L349-L392) · [居民项目收益](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/settlementText.ts#L35-L45)

这件事最有价值的地方在于，**玩家帮过一次，后来城镇有能力自己解决同类问题**。与此相比，「找回路标」只要求到采集点做标记，「清理道路」明说任意地点亲手打倒三个敌人即可。交付会给钱、文明点、好感和一定繁荣，但既不检查路上有没有敌人，也不会因此派出对话里答应开工的队伍。玩家读懂了任务，却很难指着路上的变化说“这是我做的”。[任务指引](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/peopleRoad.ts#L57-L64) · [委托结算](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/people.ts#L116-L134)

我建议让**真正受阻的商车、采集队或援军**产生这类委托。亲自清障、护送过去、派巡逻队都算。完成的标志是那一车货终于到了。附近没有这样的世界事件时，保留一份简单的讨伐悬赏也很好。

### 把自己的武器交给一名老兵

普通士兵在 4 和 10 点战功时获得老兵、精锐加成。符合条件的精锐拿到你借出的武器，身边有可用兵和空闲小队，就能领队护航。送达后他自己的履历会多一次成功记录，接替他的人不会继承。收回武器也会改变他下一次能否带队。**这时玩家有理由说“我敢让这个人独自办一件事了”**。驻城队长仍由伙伴担任，不能把这段能力描述成普通兵已能自由晋升边境将军。[战功](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/merit.ts#L5-L16) · [护航人选](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/convoy.ts#L32-L54) · [个人履历](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/soldier-service.test.ts#L59-L105)

另一种故事来自劫掠。下手前看得到货物、守卫和被举报的风险。报信人能否逃走、附近是否有巡逻队会影响结果。拒赔可能引来个人禁运和追兵。这里的「开战」目前是有限的追讨，打退追兵或等到停战可以恢复交易。[袭击与索赔界面](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/highwayChoices.ts#L18-L48) · [证人用例](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/highway.test.ts#L158-L201) · [停战](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/reprisals.ts#L115-L144)

### 拿到永恒王冠，仍然可以让人安息

你举的例子恰好能看清这次改进。8.8 的线索很早就写出终阶重生条件。合并版先告诉你能唤起亡者或让他们安息并治疗，两者都能积魂，后面才逐步说明更强的能力。遗骸旁的选择会显示人数、治疗量、具名战士、消耗和放弃的另一种用途。不可逆的仪式默认不选，第一次完成后又会说明下一处遗骸仍能重新选择。[旧线索](https://github.com/Leo10250/Commander-Sim/blob/61bc50eb1af6c19e26a2b5228fc0c73ade73f159/src/view/unlivingSigns.ts) · [新线索](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/unlivingSigns.ts#L79-L87) · [选择卡](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/crownChoices.ts#L50-L77) · [首次仪式](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/roadReports.ts#L249-L263)

这保留了一种很好的角色扮演空间。玩家可以在每次手动施术时都选择安息，也可以看到熟悉的名字时改变主意。这里的取舍针对每具遗骸，两条路共用同一套王冠成长，尚未形成两套独立的国家路线。

## 两种联机，各有一个容易伤害信任的时刻

### 共治 · 两个人都被承诺了下一块地

**已用两个中文浏览器窗口复现。** 固定种子 351，预置两位统帅都在灰木村、各自带有材料、仓库为空且没有在建项目。两位玩家都打开居民页，分别接受农人 Ludo 和铁匠 Iris 的委托。

1. 两人都读到「优先建设」和「交付后不能改选」。房主先给 Ludo 心木，村庄已决定优先建磨坊。
2. 客人保持原页面。此时[提交前的截图](coop-review/iris-before.png)仍承诺优先建军械坊。
3. 客人交付日钢，扣料、入库、奖励和下一份委托都正常。[提交后的城镇大事记](coop-review/iris-after.png)显示，只有 Ludo 那行获得了建设优先权。模拟状态也确认，Iris 这一笔只补了库存。

原因很具体。居民页主要跟随自己的委托变化刷新，交付时又按照城里最新的工程重算效果。两人都成功履约，后交付的人却没看到新的条件。[页面刷新](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/townDesk.ts#L152-L170) · [界面预告](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/peopleDesk.ts#L114-L122) · [优先权规则](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/settlementTypes.ts#L44-L58) · [结算](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/people.ts#L116-L134)

**优先修这里。** 若交付效果改变，保留材料，改问一句「Ludo 的磨坊已获支持。这份日钢将只补库存，仍要交付吗？」如果工程已开工，就显示实际会加速哪项工程。效果没变时继续一键交付。

同样的分寸适用于立国。现在客人可以单独立誓，两人的号角一起变为新的能力，军令依然独立。界面说明了永久性和先立誓者决定旗帜，但缺席的人没有参与决定的机会。只在少数共用且永久的决定上给另一方预览和表态的机会。日常采买、选田、接任务无需两个人互相批准。[共治建国测试](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/expedition.spec.ts#L464-L490) · [誓言预览](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/council.ts#L164-L220)

### 分国结盟 · 朋友帮得太快，战斗反而没算

联机霜港是主地图的两波防守。单人越过山隘、下矿和攻城的完整远征没有照搬过来。提示说两军均可参战，但在分国模式，如果点烽火的一方和自己的部队在第一波完全没造成伤害，盟友清完敌人后防守状态会被直接清掉。已有测试明确重新点了一次烽火。共治时任一方贡献都算。[提示](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/passDefense.ts#L14-L22) · [伤害记账](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/encounters.ts#L602) · [重置条件](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/passDefense.ts#L37-L51) · [复测用例](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/expedition-pass.test.ts#L109-L128)

这里有个反直觉的结果。最喜欢经营的人完全可以合情合理地说「你帮我守，我去筹材料」，系统却可能把这次协作判成她没参与。**先写清哪一方必须参战，显示参与是否已记入，失败时提示去山门重燃烽火。** 再考虑把真实的治疗或守点也算贡献。

战后还有一次反差。单人明确告诉你 Runa 是铁匠、产日钢，Ivar 是果农、产月果，只能邀请一人永久定居，也能先送货以后再选。联机邀请选项主要给出人名和目的地，接下来就问如何护送。同一个人又不能被两个王国重复接走。这种信息最该在决定前出现。[单人邀请](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/passCards.ts#L206-L213) · [双人邀请](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/passDefense.ts#L29-L40) · [乘客归属](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/mountainRoad.ts#L85-L101)

## 我最想挑战的两项取舍

**第一座城就能训练十二种专兵。** 8.8 有一段具体的经历。守住第一座城后，Suri 等玩家安排出发。她带来的技艺能和目的地已有的工艺结合，路上能出事。#4 拿掉了这条工匠车队教学链。玩家占领首城就能免费改训全部十二类，已有部队和各类训练进度都保留，每城前两次工坊招募共用免费额度，后续一般才需要当地库存。[旧版的 Suri 和工匠车队](https://github.com/Leo10250/Commander-Sim/blob/61bc50eb1af6c19e26a2b5228fc0c73ade73f159/src/game/diaspora.ts#L92-L154) · [新版首城实测规则](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/tests/workshop.test.ts#L24-L74) · [切换记录](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/diaspora.ts#L122-L143)

这确实解决了“学了新技术，以前的兵会不会没了”的顾虑。我会保留免费切换和早期就能玩到强兵的快乐。把**每座城特别擅长什么**留给探索。例如两座城都能试招龙骑士，但救回某位老师的城能把龙骑士编入常备援军，或教出独有的配合。这样，发现一位师傅仍然值得专程护送，也不会让每次换兵都要再跑一趟。

**生产可以托付，补给和增援还需要更多主动权。**

- **农庄**在安全时会自行种收、留饲料、养鸡收蛋，危险时暂停。想回去卖蛋或做饭可以回去。喜欢经营的人仍可决定偏向丰收还是养鸡。[农庄运转](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/estates.ts#L221-L275)
- **建筑**排队只看本城可用库存。第一项缺料会挡住后面付得起的项目，玩家可以手动调整顺序。若缺一心木、两日钢，且商路和据点都没补上，只靠派人就得下三次指令。可让玩家选一次「为鹰眼塔备齐材料」，指定预算上限。遇到封路、超支或需要改优先级时才请人决定。[队列](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/buildQueue.ts#L73-L94) · [成本](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/estateRules.ts#L23-L28) · [单次派遣](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/supplyCrewDesk.ts#L23-L40)
- **援军**确实会受后方影响。兵营与近期到货能缩短常规训练周期，共治时城镇志愿兵交替分给两人。但联机关掉了单人自动派余兵和沿途支援这套逻辑。普通召集面向当前可用的兵，「全军随我」又会把守军和队长一起带走。值得试验的是每位统帅各自决定留足防守后，新兵持续去哪里。[训练与分配](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/townDrill.ts#L30-L38) · [归属](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/townDrill.ts#L63-L96) · [联机例外](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/game/banners.ts#L184-L218) · [全军出动的代价](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/bannerOrders.ts#L45-L63)

## 下一次，先用同一座城检验两种乐趣

她喜欢经营领地，本身就足以成为设计目标。哪怕一整晚没有打仗，她也应该能讲出灰木村和隔壁那座城有什么不同，自己为什么喜欢这里。前线收到的好处只是另一种回报。共治适合检验两人的选择能否彼此成就，分国结盟则更适合看她能否把自己的领地经营出个性，同时保留一起冒险的理由。

我会按下列顺序推进。这里都是评审建议，尚未改变游戏规则或实验编号。

1. **让承诺可信。** 先解决同城交付时预览失效、霜港战斗重置和定居选择信息不足。这些问题都能让一个判断正确的玩家得到无法解释的结果。
2. **让两人能回到同一局。** 如果目标包括跨几个晚上经营同一个王国，联机续档应排在扩建更多生产系统之前。现在访客断线有 45 秒重连窗口，房主退出或刷新后无法载入双人世界。近期至少在开局和退回房间前明确说明。[重连窗口](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/room.ts#L453-L457) · [房间限制](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/README.md#disconnects-and-room-changes)
3. **做一次从后方到前线、再回到家乡的试玩。** 选灰木村，让一人扶持 Iris、安排建筑，另一人领军在外。等城镇运转起来，两人一起出门。看能否在前线认出灰木村贡献的兵或物资，能否从镇上的记录认出谁保护了它。可以用同一名护航老兵，把本地 9.x 的战团记忆与双人版的建设串起来。这个完整故事仍是试验目标。
4. **第二局换个做法。** 不亲自采集、不逐件派人，两人都出去打仗。允许发展慢一些。若不得不反复回城处理同一种短缺，说明自动化还不够。若经营者精心建设和完全放手的结果没有区别，说明她的决策还不够重要。

最值得问双方的一句话是 **“这场仗或这座城，有哪件事因为对方的决定才变成现在这样？”** 如果两个人能从不同地点讲出同一件事，而且下次愿意换一种做法，这两个玩法就真正走到了一起。

---

### 核验范围

在独立的 #5 合并版本中对照两次差异、模拟逻辑、玩家能看到的中英文提示和回归用例。实际运行的 **284 项针对性模拟测试**通过。项目自带的浏览器测试中，我选跑了 **7 个场景**，复测后全部通过，覆盖农庄自动运转、缺料指引、采集返程、工坊改训、共同立国、分国立国后访客重连、两人同时吹号。首次沙箱内联机未能建立连接，随后使用本机独立浏览器会话与回环房间服务复测成功。同城交付问题另用一项定制模拟和一项中文双窗口场景复现，不计入上述通过数。测试用受控起点，没有进行完整长局、跨电脑网络或长期平衡验证。

**另有两项与玩法分开考虑的发布设置。** #4 为指定的 GitHub Pages 站点配置了外部启动计数，并在符合条件的 HTTPS 构建提供支持 T-Mao 的 Stripe 链接。#5 增加通过检查后自动发布分支预览的流程。如果以后采用这些发布设置，可单独决定是否保留。此次评审没有改动部署。[托管配置](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/hosting.ts#L1-L18) · [计数条件](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/webAnalytics.ts#L28-L38) · [支持链接](https://github.com/Leo10250/Commander-Sim/blob/ce25bf164295e0094856f72969289770562a8779/src/view/release.ts#L26-L36)
