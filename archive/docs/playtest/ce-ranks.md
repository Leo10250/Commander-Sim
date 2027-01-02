# Earn a new move · 统帅练出新招

M2b · CE-26 · fixed armies · 28 December 2026 · [Test contract](../CIVILIZATION-TESTS.md#p2--personal-growth-before-m3) · [Implementation log](../CIVILIZATION-IMPLEMENTATION.md)

**Keep 6 / 16 / 32 renown.** The later schedule left only 24 of 64 sides at rank II by a minute in the two active comparisons. The retained timing reached 52 of 64. It gave 51 of 64 a full minute as the living commander at rank IV, compared with 44 of 64 on the later schedule. In the larger paired comparison, the first to IV won 12 of 24 games, the same as the passive control. Automated policies share seeds, scripts and opponents. They cannot establish how quickly a new player understands the change.

**保留 6 / 16 / 32 声望。** 两轮主动对打中，原门槛让 64 方中的 52 方在首分钟内升至二级，51 方满级后还能亲自操控统帅至少一分钟。较晚的 12 / 24 / 64 只有 24 方和 44 方。较大的配对组里，先满级者赢了 24 局中的 12 局。下文为脚本、浏览器实战与定向测试，真人是否能在五秒内看懂仍待验证。

## Try it · 试招

1. Follow your portrait at the bottom. The top left number tracks civilization. K at the impact of an enemy attack, or Space just as it would hit, earns a 1.5 s opportunity from rank II. Tap J or walk into Auto range. The first unprotected ordinary soldier can be pushed another 24 units along your aim. A missed J spends it. A canceled windup, guard, heavy, Q or E leaves it available until time runs out.
2. At III, I opens the skill panel. Move left or right to Q, up or down to compare, Enter to apply. Escape discards a preview. A pointer can preview a row and confirm separately. You can retain Standard for the whole game. Sweep gives 30% more arc at 80% reach, Thrust gives 40% more reach at 55% arc. Same structure footprint, damage, interrupt and cooldown. Idle commander only, with five seconds clear of qualifying combat. A stale life cannot apply a choice.
3. At IV, line up a file of soldiers before sounding a charged R. It still supports the army. Your next basic J within six seconds can reach one additional soldier for half damage. The bow follows the existing lane, spear extends reach by 25%, other weapons widen the arc by 25%. The regular hit cap, targets and damage stay intact. No additional stagger, displacement, renown, horn charge or chaining from this contact. A front shield, protected leader, major, camp or wall can deny it. The formation hint is advisory.
4. A fall clears armed attacks. The commander retains rank and the last confirmed Q, with no effect on the controlled soldier. Rematch starts over. The former passive damage and damage reduction, last-rank cooldown reductions and higher last-rank Guardian multiplier were removed. Guardian keeps its original ×1.6 bash. The five specialties, six weapons, three armor choices, devices, parry and base horn remain.

看下方头像旁的声望。二级在受击瞬间按 K 招架或空格闪避，1.5 秒内轻击能额外击退首名符合条件的士兵。自动攻击同样生效。三级按 I，左右找到 Q，上下比较，回车应用，Esc 放弃预览。标准、横扫、突刺各有取舍，对建筑的范围不变。脱离交战五秒且统帅处于空闲状态才可切换。四级号角蓄满后按 R，六秒内的下一次轻击有机会多打中一名士兵，造成一半伤害。弓沿原射线追击，矛延长，其他武器扩弧。阵亡会清空待发效果，接管的士兵没有统帅招式。统帅回归保留等级和已选招式，重赛清空。

![Rank accents at actual size and enlarged for six weapons](ce-ranks-sprites.png)

[Early silhouettes](ce-ranks-sprites-before.png) · [Group opportunity at 768×480 in grayscale](ce-ranks-rally.png). The narrow view also shows a local ground label under the objective region. Recheck map labels at M4. The commander stays visible.

| Earn II with K · 招架升级 | Auto J connects · 自动击退 | Read the cause · 升级缘由 |
| --- | --- | --- |
| ![Riposte with 42 percent horn](ce-ranks-ii.png) | ![Push confirmed at 49 percent horn](ce-ranks-ii-result.png) | ![Parry earned three renown](ce-ranks-ii-why.png) |

An [earlier frame](ce-ranks-ii-before.png) passed a text check while the promotion covered the hit confirmation. The test now checks **visibility** in order. It starts the Red guest with three renown in a prepared 100-side encounter. Blue fires a bow. Red presses K then walks, never J, R or I. Two 51-point spear contacts resolve. The IV variant also sounds R and hits a different soldier for 26. Three repeats apiece passed after the fix. Separate issue at IV, [overlapping floating captions](ce-ranks-iv-before.png) and [corrected spacing](ce-ranks-iv-after.png).

| Q on the host · 主机预览 | Q on the guest · 客机实战 |
| --- | --- |
| ![English shape and lock](ce-ranks-compare-en.png) | ![Chinese comparison in play](ce-ranks-compare-zh.png) |

## Paired trials · 配对对战

From the M2 fixed control (09c1857), change presentation only, then replace one passive per build in rank order. Old and Cues produced the same gameplay records across all 16 matches after excluding payload size and added award details. IV includes all three substitutions. Only then change to 12/24/64 (Late). Each version ran eight read and eight active games. Fixed 100 per side. No change to horn income, clock, event schedule or army rules.

- Read used seeds 127 and 377, rush, escort, village and counter against practice. The observer let the existing policies play. Twelve early II awards at tick 157 came from guard kills. The later label distinguishes sentries from other creatures. Compare the [historical observation](../CIVILIZATION-TESTS.md#p2--personal-growth-before-m3) separately. Its 13/16 before half-time came from an earlier build.
- Active used the same seeds and equipment on both sides. Mirror rush against counter and escort against defend. Both use K, evasion, Q and R when available. Blue prefers Sweep, Red Thrust. B reverses the preference, adds counter against defend in both directions and adds seeds 512 and 937. Each B row represents 24 games. Control B uses the earlier bonuses.
- Wait B is a decision experiment on IV B. After electing R, wait up to three seconds for a group in the current aim. The live client suggests the timing. It never turns, delays a button or promises a hit. All 192 games finished without a timeout.

Each row counts both sides, including defeated players. Match and crossing times are medians in seconds, crossings only among those reaching the rank. The final two columns count sides with at least a minute after reaching IV, then those with a minute after subtracting time outside the living commander.

| Build / decisions | Sides | Match s | II / III / IV s | II by 60 | Reached IV | IV before half | 60 s left | 60 s hero |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Old read | 16 | 292.8 | 2.6 / 43.3 / 120 | 15 | 16 | 12 | 15 | 13 |
| Old active | 16 | 188.3 | 17.2 / 75.5 / 121.3 | 14 | 13 | 12 | 10 | 10 |
| Cues read | 16 | 292.8 | 2.6 / 43.3 / 120 | 15 | 16 | 12 | 15 | 13 |
| Cues active | 16 | 188.3 | 17.2 / 75.5 / 121.3 | 14 | 13 | 12 | 10 | 10 |
| II read | 16 | 419.7 | 2.6 / 40.3 / 116.4 | 15 | 16 | 12 | 16 | 16 |
| II active | 16 | 175.2 | 17.2 / 75.8 / 121.3 | 14 | 14 | 10 | 12 | 11 |
| III read | 16 | 309.6 | 2.6 / 40.3 / 116.4 | 15 | 16 | 10 | 16 | 13 |
| III active | 16 | 195.1 | 17.2 / 75.8 / 121.3 | 14 | 14 | 13 | 12 | 12 |
| IV read | 16 | 418.6 | 2.6 / 40.3 / 116.4 | 15 | 16 | 13 | 16 | 14 |
| IV active | 16 | 192.5 | 17.2 / 75.8 / 121.3 | 14 | 14 | 12 | 12 | 11 |
| Late read | 16 | 303.5 | 26.3 / 64.8 / 171.3 | 12 | 13 | 4 | 13 | 10 |
| Late active | 16 | 181.6 | 53.5 / 77.6 / 174.6 | 8 | 12 | 7 | 10 | 9 |
| Control B | 48 | 305.7 | 28.9 / 121.3 / 135.6 | 38 | 44 | 35 | 40 | 39 |
| IV B | 48 | 327.2 | 28.9 / 121.4 / 136.6 | 38 | 46 | 32 | 42 | 40 |
| Late B | 48 | 303.6 | 120.5 / 127.3 / 178.9 | 16 | 40 | 15 | 36 | 35 |
| Wait B | 48 | 305.3 | 28.9 / 121.4 / 136.6 | 38 | 46 | 33 | 41 | 38 |

### Exposure and outcomes · 各等级的时间与战果

Time in rank uses all sides, zero for an unreached rank. Separate medians need not sum to the median match. IV hero subtracts absence. Count promotions within one second of an era, capture or kill. Ties for first IV excluded. “Camp <90” counts camps damaged before 90 s. Count sides falling 25 soldiers behind, then returning at least to parity, then winning after that recovery. Strength sampled every half second. Takeover counts sides with at least one. Repeat counts sides with two or more qualifying advanced fights per the unchanged engagement observer.

| Build | I / II / III / IV s | IV hero s | Era / site / kill overlap | First IV won | Camp <90 | Behind / drew level / won | Takeover | Repeat |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Old read | 2.6 / 25.5 / 39.8 / 175.8 | 141.7 | 1 / 0 / 38 | 7/8 | 0 | 9 / 2 / 2 | 8 | 7 |
| Old active | 17.2 / 24.7 / 7.2 / 97.8 | 78.5 | 0 / 0 / 31 | 5/8 | 4 | 7 / 2 / 1 | 7 | 2 |
| Cues read | 2.6 / 25.5 / 39.8 / 175.8 | 141.7 | 1 / 0 / 38 | 7/8 | 0 | 9 / 2 / 2 | 8 | 7 |
| Cues active | 17.2 / 24.7 / 7.2 / 97.8 | 78.5 | 0 / 0 / 31 | 5/8 | 4 | 7 / 2 / 1 | 7 | 2 |
| II read | 2.6 / 25.5 / 12.1 / 307.7 | 251.2 | 0 / 1 / 40 | 7/8 | 1 | 9 / 1 / 0 | 12 | 7 |
| II active | 17.2 / 24.7 / 5.6 / 86.3 | 80 | 1 / 0 / 31 | 5/8 | 4 | 7 / 1 / 1 | 7 | 0 |
| III read | 2.6 / 25.5 / 26 / 153 | 103.4 | 0 / 1 / 39 | 7/8 | 1 | 9 / 2 / 0 | 11 | 6 |
| III active | 17.2 / 24.7 / 5.7 / 103.7 | 83.6 | 1 / 0 / 32 | 5/8 | 4 | 8 / 2 / 2 | 7 | 0 |
| IV read | 2.6 / 25.5 / 26.2 / 357.9 | 205.5 | 0 / 1 / 40 | 8/8 | 0 | 10 / 2 / 1 | 12 | 8 |
| IV active | 17.2 / 24.7 / 5.7 / 101.1 | 80 | 1 / 0 / 32 | 4/8 | 4 | 7 / 1 / 1 | 7 | 0 |
| Late read | 26.2 / 29.9 / 76.6 / 114.3 | 76.1 | 1 / 3 / 35 | 7/8 | 0 | 9 / 1 / 0 | 11 | 3 |
| Late active | 53.4 / 15.4 / 47.4 / 68.2 | 63.3 | 0 / 0 / 29 | 6/8 | 4 | 7 / 2 / 2 | 7 | 1 |
| Control B | 28.8 / 24.7 / 4.9 / 154 | 114 | 0 / 0 / 112 | 12/24 | 8 | 22 / 9 / 5 | 31 | 18 |
| IV B | 28.8 / 24.7 / 5.3 / 149.3 | 108.9 | 1 / 0 / 115 | 12/24 | 8 | 23 / 4 / 4 | 31 | 17 |
| Late B | 120.4 / 2.7 / 42.4 / 113.1 | 76.9 | 1 / 0 / 103 | 17/24 | 8 | 23 / 4 / 4 | 31 | 16 |
| Wait B | 28.8 / 24.7 / 5.3 / 148.1 | 90.1 | 0 / 0 / 115 | 13/24 | 8 | 22 / 2 / 2 | 32 | 21 |

The early rush beat the committed counter 4/4 in each active row and 8/8 in every B row. It was 0/2 against practice in each read row. This is a real weakness of one response to a rush. The change did not increase that count. In IV B, 15 of 22 unique first-to-II players won compared with 14 of 22 in Control B. With later thresholds 17 of 24 first-to-IV players won. The first promotion can still be very early, and III often follows closely into IV. Keep comparisons available between fights. Watch comeback rates closely. IV B has four returns to parity from 23 deficits versus nine of 22 in Control B. Wins after recovery changed from five to four. With the same policies, a single hit that changes a death, route or wave can move the rest of a match.

早攻对固定反制脚本各组全胜，对练习对手却两战全败。满级先手的胜率在大组没有增加。落后至少 25 人后恢复到持平的次数从 9/22 降至 4/23，逆转取胜从五次降至四次。这个风险应带入扩军试验。不能把短暂升至三级等同于已经有机会使用长距离盾击。

### Contacts · 实际命中

Count timed K and dash activations, then empowered basic releases, actual extra pushes, and unique commanders landing them. For Q count unique selectors and all commander bashes. For R count horns, then rank IV activations, releases, actual extra hits and unique commanders landing one. A double charge spends both and is also listed separately. Opponent responses are blocks, parries and evades when the source was the rival directly. These include regular hits. No credit for merely lighting up the control.

| Build | K / dash | J / push / users | Style users | Q std / sweep / thrust | R / primed | J / extra / users | Both | Opp. B / P / E |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Old read | 0 / 0 | 0 / 0 / 0 | 0 | 43 / 0 / 0 | 109 / 0 | 0 / 0 / 0 | 0 | 6 / 0 / 1 |
| Old active | 0 / 0 | 0 / 0 / 0 | 0 | 179 / 0 / 0 | 66 / 0 | 0 / 0 / 0 | 0 | 0 / 4 / 10 |
| Cues read | 0 / 0 | 0 / 0 / 0 | 0 | 43 / 0 / 0 | 109 / 0 | 0 / 0 / 0 | 0 | 6 / 0 / 1 |
| Cues active | 0 / 0 | 0 / 0 / 0 | 0 | 179 / 0 / 0 | 66 / 0 | 0 / 0 / 0 | 0 | 0 / 4 / 10 |
| II read | 2 / 3 | 2 / 0 / 0 | 0 | 26 / 0 / 0 | 169 / 0 | 0 / 0 / 0 | 0 | 1 / 2 / 5 |
| II active | 12 / 23 | 33 / 7 / 5 | 0 | 175 / 0 / 0 | 51 / 0 | 0 / 0 / 0 | 0 | 0 / 4 / 10 |
| III read | 1 / 4 | 1 / 0 / 0 | 8 | 26 / 0 / 0 | 124 / 0 | 0 / 0 / 0 | 0 | 1 / 0 / 5 |
| III active | 13 / 21 | 24 / 3 / 3 | 12 | 82 / 48 / 51 | 63 / 0 | 0 / 0 / 0 | 0 | 0 / 6 / 9 |
| IV read | 4 / 3 | 4 / 0 / 0 | 8 | 29 / 0 / 0 | 156 / 140 | 106 / 9 / 7 | 0 | 0 / 2 / 6 |
| IV active | 8 / 18 | 18 / 6 / 6 | 12 | 72 / 37 / 35 | 63 / 51 | 35 / 3 / 3 | 3 | 0 / 2 / 9 |
| Late read | 1 / 4 | 1 / 0 / 0 | 8 | 16 / 0 / 0 | 106 / 70 | 58 / 3 / 3 | 0 | 2 / 0 / 4 |
| Late active | 10 / 18 | 19 / 5 / 5 | 11 | 79 / 34 / 32 | 61 / 37 | 26 / 1 / 1 | 2 | 0 / 3 / 9 |
| Control B | 0 / 0 | 0 / 0 / 0 | 0 | 822 / 0 / 0 | 208 / 0 | 0 / 0 / 0 | 0 | 0 / 10 / 20 |
| IV B | 28 / 60 | 69 / 20 / 18 | 40 | 197 / 169 / 162 | 202 / 163 | 138 / 9 / 8 | 6 | 0 / 6 / 15 |
| Late B | 31 / 49 | 58 / 17 / 14 | 40 | 195 / 164 / 151 | 194 / 119 | 98 / 6 / 6 | 3 | 0 / 5 / 16 |
| Wait B | 31 / 59 | 70 / 16 / 13 | 40 | 201 / 137 / 148 | 173 / 132 | 111 / 17 / 15 | 9 | 0 / 7 / 16 |

Practice initially equipped Sweep but never fired it because Auto restarted J on the first legal tick. Reserving the genuine recovery boundary for Q gave 108 Sweep releases in eight follow-up games. Median duration 418.6 → 362.9 s and repeat sides 8 → 10. A further eight with a delayed AI horn produced eight extra contacts versus five in the corrected control, but only seven repeat sides, two recoveries versus four, and 103 versus 123 total horns across both sides. Keep AI support timing. The player can wait for alignment. The first actual pushed or extra J contact in IV B had a median of 185.6 s among successful users. This is later than the unlock. It is not a claim of a successful push for everyone.

### Played through to the next lobby · 双端对战到重赛

Production bundles, separate Chrome clients, real local WebRTC and keyboard and menu actions. Fixed 100, result and rematch verified. Scripted players, no injected rewards. Times from the host promotion history and release tick, selection at the first observed host frame. Zero client errors. Distinct from the prepared arrow test above.

| Session / seat | Kit | II / III / IV s | Observed outcome |
| --- | --- | --- | --- |
| 127 Blue EN | Auto bow, no I | 2.5 / 75.3 / 183.8 | Pushed at 191.5 and 193.0 s, no additional Rally contact |
| 127 Red 中文 | Manual greatsword | 2.2 / 187.3 / 193.1 | Thrust equipped at 214.3 s. Won at 350.7 s. Camp HP 0 / 2,990. Losses 160 / 104 |
| 377 Blue 中文 | Auto spear, no I | 2.5 / 184.8 / 187.5 | Pushed at 188.3, 191.5 and 237.7 s. Extra hits at 233.2 and 288.7 s. Won at 364.4 s. Camp HP 3,000 / 0. Losses 116 / 160 |
| 377 Red EN | Manual sword | 187.6 / 188.6 / 192.2 | Thrust equipped at 225.1 s. Push and extra contact together at 238.2 s |

| Two battles without I · 自动攻击 | Both effects on the guest · 双重命中 |
| --- | --- |
| ![Spear with Rally](ce-ranks-rally-contact.png) | ![Guest with Riposte and Rally](ce-ranks-rally-combo.png) |

The first match exhausted Blue's supply and finished with only two Blue ground soldiers to Red's 52. The second reversed the collapse, 50 Blue to one Red. A personal opening did not by itself overcome the army gap. Both battle captures precede the floating-caption adjustment. The coached encounter proves that a player can do something new immediately at II. A five-second unaided identification task and another look at full late density are reserved for the independent review.

中文客机用长矛的定向对打检验了不按 I、J、R 的二级反击。正式双端对局中，自动长矛在两场不同交锋都兑现了成长，手动剑客则在 238.2 秒同时击退并多击中一人。两局结算时双方地面兵力分别为 2 对 52、50 对 1。个人反击未能独自扭转全军溃败。

## Delivery and display · 传输和显示

Version 23. Host Chinese, guest English, 250 per side. Chrome 159.0.8154.113 on Windows 11 Pro 10.0.26300, AMD Ryzen 7 7800X3D 8-Core Processor. Local emulation. Moderate 50 ms / 8 Mbit/s, target 100 / 8, reduced 100 / 4, limited 200 / 2. Inject 1% and 3% loss at 100 / 8. Drop omits every fifth state directly. Report measured milliseconds, command to displayed Pin change with four attempts per row, and recovery after clearing the impairment. RTT samples are also sparse.

| Network | RTT p95 | Age p95 | HUD p95 | Peak queued B | Skipped | Clear ms | Dropped | Mbit/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| direct | 0.4 | 32.7 | 43.3 | 0 | 0 | 26 | 0 | 2.89 |
| moderate | 78.5 | 91.9 | 112.9 | 12366 | 0 | 30 | 0 | 2.96 |
| target | 139.2 | 145.8 | 190.8 | 24790 | 46 | 43 | 0 | 2.38 |
| reduced | 146.8 | 144.8 | 193.2 | 12467 | 45 | 50 | 0 | 2.42 |
| limited | 256.8 | 253.2 | 326.8 | 12463 | 127 | 106 | 0 | 1.36 |
| loss1 | 588.3 | 821.7 | 592.6 | 37697 | 144 | 57 | 0 | 1.11 |
| loss3 | 620.9 | 871.5 | 1159.5 | 43000 | 197 | 38 | 0 | 0.47 |
| drop | 0.4 | 60.4 | 56.2 | 0 | 0 | 28 | 46 | 2.75 |

3,037 publications, 2,154 matched guest observations across three connections, no shared mismatch or HUD skew. In-match and terminal reload to state after connection took 923 and 674 ms. Full loss pulse to fresh state 237 ms after recovery. Dropped Pin retried once logically, duplicate did not double-toggle, late Hold did not supersede Charge. Stale round input rejected. Rematch, room expiry at 45.2 s, and page suspension checked. No attempt took more than two seconds. The 1,159.5 ms result at 3% loss still makes timed reactions difficult.

Strict 440-view pass, English and Simplified Chinese, 90–150%, world zoom 0.58–1.88. Minimum clear center 176 px, marker 111.6 px. Checked the added actions and changing body in both seats and both WebGL and Canvas at 40/100/250, reduced motion and grayscale. Dense synthetic dual window, 55,297 B before compact creature types, 53,065 / 52,171 B after. The stress fixture combines more than the legal maxima. No removal of required release fields.

协议 23。中文主机与英文客机，双方各 250 人。主机发布 3,037 帧，各次连接均无状态差异或界面错位。局中、结算重连分别用时 923 和 674 毫秒。模拟丢包 3% 时一次指令等到 1,159.5 毫秒才显示，无法据此保证远程招架手感。440 种布局检查通过，另测了低动态、灰度及两种渲染器。

## Reproduce · 复测

Use Node 22.23.3, installed dependencies, Chrome and loopback only. Use fresh output labels. Use the fixed [combat checkpoint](../../../src/game/mastery.ts) at 749fb5a for the accepted rules. The individual substitution rows used isolated local source copies in order. They are historical measurements. The final build includes the later AI recovery, casualty and presentation fixes. No alternate rules in the lobby.

```powershell
$env:PLAY_CHANNEL='chrome'
npm run build
npm run test
npm run test:e2e -- tests/bash-style.spec.ts tests/skills.spec.ts
node bench/play.mjs trial-mastery 100 127 normal mastery
node bench/play.mjs trial-timing 100 377 swap timing
node bench/mastery-cues.mjs trial-gpu webgl
node bench/mastery-cues.mjs trial-software canvas
node bench/viewport.mjs trial-views --inputs --menus --strict
node bench/link.mjs trial-link 250 --swap
$env:PACE_LOG='.local/ce/trial-ranks.jsonl'
$env:PACE_PERSONAL='read'
node --import tsx bench/pace.ts 100 '127,377' ranks
$env:PACE_PERSONAL='active'
foreach ($pair in 'rush-counter','counter-rush','escort-defend','defend-escort') {
  node --import tsx bench/pace.ts 100 '127,377' $pair equal
}
foreach ($mode in 'reverse','window') {
  $env:PACE_PERSONAL=$mode
  foreach ($pair in 'rush-counter','counter-rush','escort-defend','defend-escort','counter-defend','defend-counter') {
    node --import tsx bench/pace.ts 100 '127,377,512,937' $pair equal
  }
}
node bench/personal-report.mjs $env:PACE_LOG
Remove-Item Env:PACE_PERSONAL, Env:PACE_LOG
```

[Observer](../../../bench/personal.ts) · [Threshold and contact tests](../../../tests/mastery.test.ts) · [Two-seat actions](../../../tests/bash-style.spec.ts) · [Wire pressure](../../../tests/overflow.test.ts). The observer's warmup-free timing is simulation time. For worker and latency budgets use the separate repeated profiles below.

## Matched M2 to M2b measurements · 同机复测

Windows PC above, 144 Hz, Node 22.23.3. Separate, sequential runs with no other game tests. Same opening and scripts as [M2](ce-road.md), three repetitions per row. Values in milliseconds. Median of corresponding per-run quantiles, worst individual maximum. Include exports to both endpoints in worker time. Decoding occurs at the destination. The rules change subsequent actions, so compare the overall cost of running each version, with no claim of identical action traces across versions. Budgeted sizes only. No change to the unsupported status of 400 or 1,000.

| Match | M2 p95 | p50 | p95 | p99 | Worst | Δ p95 % | Peak B | Steps >16.67 ms | kbit/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| worker/0 | 0.05 | 0.021 | 0.056 | 0.098 | 0.409 | 12 | 1101 | 0/0/0 | 202 |
| worker/40 | 1.18 | 0.42 | 1.176 | 1.459 | 5.031 | -0.34 | 15068 | 0/0/0 | 2812 |
| worker/100 | 1.843 | 0.594 | 1.758 | 2.129 | 4.421 | -4.61 | 22575 | 0/0/0 | 4017 |
| worker/250 | 3.65 | 1.044 | 3.976 | 4.753 | 12.265 | 8.93 | 31861 | 0/0/0 | 5017 |
| defense/open | 4.184 | 2.137 | 3.898 | 7.149 | 20.916 | -6.84 | 10866 | 1/1/1 | — |
| defense/follow | 5.096 | 3.135 | 4.858 | 7.685 | 27.828 | -4.67 | 16528 | 1/1/1 | — |
| defense/charge | 5.545 | 3.251 | 5.281 | 7.295 | 17.343 | -4.76 | 16697 | 1/0/1 | — |
| defense/six | 5.041 | 3.102 | 4.559 | 7.626 | 18.314 | -9.56 | 17755 | 1/1/1 | — |

| Worker | Sim p50/95/99/max | Pair p50/95/99/max | Decode p50/95/99/max | Heap MiB p50/95/99/max |
| --- | ---: | ---: | ---: | ---: |
| 0 | 0.01/0.025/0.046/0.406 | 0.025/0.047/0.079/0.399 | 0.015/0.028/0.048/0.422 | 17.804/21.269/21.792/21.88 |
| 40 | 0.255/0.88/1.115/4.718 | 0.262/0.387/0.513/2.392 | 0.212/0.316/0.406/1.806 | 21.028/26.361/29.836/29.969 |
| 100 | 0.357/1.444/1.765/4.138 | 0.278/0.414/0.472/0.957 | 0.245/0.385/0.484/1.945 | 31.321/41.129/41.893/43 |
| 250 | 0.758/3.435/4.188/11.304 | 0.429/0.669/0.762/1.989 | 0.388/0.64/0.734/1.947 | 39.224/47.013/49.017/49.264 |

The 250-side p95 increase was 0.326 ms. At 250 the average guest payload was 5,017 kbit/s vs 5,250 in M2. At 40 the per-unit share of common state is larger, 2,812 kbit/s despite the small start. Heap figures include benchmark state and transient buffers. The retained-heap test across equal rematches remains a separate [network gate](../CIVILIZATION-TECH.md).

### Simultaneous defense · 密集守城

300 soldiers per side, 123 buildings, six squads, Blood Moon. Legal starts with 12 jobs and Jobs attempts every repair. The final four are extra combined stress cases. Compare the same setup across builds. Subsequent casualties and counts differ. Each within-build repeat preserved the action and population checks. All three cold legal p99 values 13.744 / 11.383 / 12.180, jobs 12.462 / 11.894 / 12.743. The first simulation step after taking a dense position can still hitch. Carry that issue forward. Repair pressure used 7.741 Mbit/s. The synthetic maximum used 8.825 Mbit/s. Neither is a normal-play average.

| Pressure | p50 | p95 | p99 | Worst | Δ p95 % | Pair p95 | Decode p95 | Peak B | Overruns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| legal/first | 2.933 | 8.941 | 12.18 | 42.936 | -6.5 | 1.297 | 0.889 | 32364 | 3/2/3 |
| legal/warm | 2.861 | 6.139 | 7.467 | 15.236 | 3 | 1.047 | 0.686 | 32364 | 0/0/0 |
| jobs/first | 3.382 | 9.101 | 12.462 | 46.469 | -5.7 | 1.37 | 1.037 | 32937 | 3/2/3 |
| jobs/warm | 3.203 | 6.335 | 7.394 | 18.86 | 3.4 | 1.098 | 0.739 | 32937 | 1/1/1 |
| 100/first | 2.605 | 7.815 | 10.994 | 38.087 | -8 | 1.236 | 0.792 | 27093 | 2/2/2 |
| 200/first | 3.271 | 5.993 | 7.222 | 15.274 | -10.1 | 1.049 | 0.716 | 32138 | 0/0/0 |
| 300/first | 3.035 | 6.53 | 7.795 | 12.843 | 5.3 | 1.136 | 0.685 | 34836 | 0/0/0 |
| max/first | 3.693 | 7.888 | 9.551 | 26.376 | 1 | 1.273 | 0.863 | 37799 | 1/1/1 |

### Real Chrome input · 浏览器操作

Pin from keydown to the first displayed result, then animation-frame intervals. Each distribution is p50 / p95 / p99 / worst. Adjacent p95 values are keydown to worker receipt and keyup to the next displayed release. All 432 changes appeared.

| Client | M2 Pin | Pin | rAF | Worker / release p95 | Missed / attempts |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40/host | 21.8 / 37 / 39.6 / 44.1 | 19.4 / 38.2 / 41.1 / 46.8 | 6.9 / 7 / 7.1 / 13.9 | 0.5 / 37.4 | 0 / 72 |
| 40/guest | 26.3 / 41.9 / 42.6 / 44.7 | 31 / 43.6 / 47.4 / 49.8 | 6.9 / 7 / 7.1 / 13.8 | 7.3 / 42 | 0 / 72 |
| 100/host | 21.6 / 37.2 / 41.8 / 44.2 | 23.3 / 37.5 / 39 / 41.7 | 6.9 / 7 / 7.1 / 13.9 | 0.5 / 37.1 | 0 / 72 |
| 100/guest | 25.9 / 42.8 / 44.5 / 56.2 | 29.6 / 48.5 / 50 / 57 | 6.9 / 7 / 7.1 / 13.9 | 7.6 / 47.9 | 0 / 72 |
| 250/host | 19.6 / 40.3 / 41.3 / 42.7 | 24.3 / 41 / 48.5 / 50 | 6.9 / 7 / 7.1 / 7.2 | 1.5 / 40.5 | 0 / 72 |
| 250/guest | 29.8 / 46.5 / 48.4 / 49.7 | 27.6 / 47.7 / 50.3 / 52.6 | 6.9 / 7 / 7.1 / 7.2 | 8.2 / 47.2 | 0 / 72 |

每方 250 人时，模拟加双端编码的第 95 百分位为 3.976 毫秒，较上版增加 0.326 毫秒。客端平均 5.017 Mbit/s，指令到画面的第 95 百分位为 47.7 毫秒。满编 300 人的密集维修场景有单步 46.469 毫秒的尖峰，三次测得的第 99 百分位均低于 14 毫秒。仍需在大量部队同时改令和接近实战上限时复查。

### Final practice pass · 练习对手

`node bench/play.mjs ce-ranks-practice 100 127 normal practice` on the frozen build. A manually controlled bow against the practice opponent in Chrome. The opponent equipped Sweep at 32 s, landed the extra hit at 161.15 s and won by destroying Blue's camp at 216.93 s. Both commanders reached IV, renown 46 / 121, captures 3 / 6, soldier deaths 47 / 39. Blood Moon was active and Blue had lost its barracks and home defenses. No client errors. Verified rematch. Concurrent fixed-control simulations make this a gameplay observation only.

练习对手在第 32 秒选择横扫，第 161 秒打出集结追加命中。血月期间蓝方兵营及主营防御被毁，虽仍有部队，主营在 216.93 秒陷落。双方都已满级。重赛正常。
