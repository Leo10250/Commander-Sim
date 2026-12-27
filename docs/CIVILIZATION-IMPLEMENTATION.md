# Civilization & Expansion · checkpoint log / 交接记录

**27 December 2026 UTC · planning only.** Read [the decision ledger](CIVILIZATION-PLAN.md) first. The earlier [implementation record](IMPLEMENTATION.md) and [published results](RESULTS.md) are historical evidence, not CE results. Current planning branch `feature/civilization-expansion`. Resolve the planning snapshot locally with `git rev-parse "refs/tags/ce-plan-v2^{commit}"` and compare with the exact SHA in the handoff. A tag names the content without embedding a commit's own hash in it. Do not move that tag.

## Verified starting points

| Reference | Object and meaning |
| --- | --- |
| Repository | [Leo10250/Commander-Sim](https://github.com/Leo10250/Commander-Sim), origin fetch/push verified. Local checkout `C:\Users\Leo\Documents\GitHub\Commander-Sim` |
| Stable main and observed remote main | `19b96e787a56ac9eacd0295686e10ab0e36b9a72`, squash of PR #1 |
| Local release branch `feature/alder-basin-armies-siege-and-world-events` | `5a9a71f8d0d23e437d91afca827db62996143cc5`, identical tree `3e069420319fd1d9dd09769dfcdc45b05ebb78fb` to main. No assumption that an old remote branch remains |
| Published | Observed `gh-pages` at `2cf74463a060e7f96e82f88d47f48da5d76378e6`. [Public game](https://leo10250.github.io/Commander-Sim/progression-v1/) identified release `5a9a71f` in build.txt, protocol 17. No deployment here |
| Validation branch `test/held-squad-order` | `a8def667988ecdf2ea673e87ae1690a9fba1edf6`. Three lines in tests/squads.spec.ts only. Planning starts here. Production identical to main |
| Historical | `feature/alder-basin@3161b4b` was the pre-v1 reference. Older log SHAs are intermediate builds. Never reset to those for CE |

Preserve unrelated files observed before planning. `bench/routes.mjs`, `bench/siege.mjs`, `docs/Commander-Sim-Guide.html`, `docs/alder-basin-playtest-review.html`, `docs/alder-basin.png`, `docs/alder-basin.svg`, `docs/territory-research.md`. Treat old local two-flag concepts as research. Preserve ignored benchmark evidence and other worktrees. Never stage entire directories. No remote changes authorized.

## Existing implementation verification

- Windows, Node 22.23.3. Production build including typecheck passed. Vite reports 533.70 kB minified entry chunk, performance watch item. All 290 rule tests passed, including 49,314 B saturation. Test-only follow-up did not alter the app.
- Full installed-Chrome run, one worker and local signaling. Initially 55/56. The guest order test at line 51 expected 30 sent, got undefined. Three isolated retries failed. Screenshot still showed T confirmation. Independent audit of tactics.release, squadHud and optional capture confirmed that the script could release before the 230 ms hold threshold. A quick tap intentionally leaves a preview. Test now holds for another 270 ms and asserts closure before host receipt. No simulation, UI or network changes. Focused 3/3 passed, then complete 56/56 passed in 12.5 min, including AI, typed code, guest orders, rejoin and rematch. Preserve the difference between tap and hold in new UI.
- New probe, fortifications and two-process browser runs at 40/100/250 and CPU-only stress measured [separately](CIVILIZATION-TECH.md). Viewed actual English and Chinese bridge and order frames. No claim of a physical Mac or a remote household pair. Browser measurements are local. Prior public room check used clients on one machine.
- Earlier complete Chrome matches on the same game tree show why the tradeoff matters. Seed 377 at 100 per side, a 12-person ferry raid destroyed the yard, a natural Blood Moon occurred and Red won at 294.87 s. In 127 Red won at 331.27 s. Both reached IV without fielding their own majors. Repeated depleted blue samples illustrate the problem a longer timer alone cannot solve. These scripted observations do not establish average match quality.
- Re-read the saved K10 15-match control and 12 tactical runs. Median lengths about 418 and 434 s. In the first sample 3/13/14 of 30 sides had 0/1/2+ advanced exchanges, 20 had at least 90 s after deployment, one timeout. In the tactical sample all 24 sides had repeated exchanges. Earlier I2 had 80/240 versus 158/192 sides repeating. Distinguish these recorded results from the fresh engineering measurements. Policy matters. Keep 20 minutes, X1 and 60 off. New growth and price calculations are isolated arithmetic, never simulated claims of player behavior.
- Mismatches resolved in documentation. O toggles Auto, F interacts, B works remotely. T supports three parties. v1 barracks accrue until full and replacements spend stored soldiers. Only the bastion has an ordinary tier chain. An available upgrade can displace the mend option on a damaged post. The smith applies 0.9 to troop attack interval. Real formation and presentation revisions after the old handoff supersede its inputs.

## Independent planning review and resolutions

| Review | Challenge | Disposition |
| --- | --- | --- |
| Gameplay and player experience | A 15% village bonus saves <1 s and disappears with a builder. A mirrored rescue could be a solo errand. Growth can conceal casualties until a sudden cliff | Drop speed perk. Show real rerouted paid troops, test disrupted staging separately. Preserve remote rescue with actual beneficiaries, trial contested crossing and non-wagon trace. Measure before/after last first life. Auto-repair default, improvements opt-in because they tie up a fighter |
| Technical architecture | Existing slot prefix, frame bounds and `4 × initial` losses fail with growth. Ruins depend on a 22% scaffold. Input receipts may starve movement | Explicit residency ledger, derived schema including result frame and bonus IDs, separate repair progress, no early cover, no farmed merit, independent movement. Keep fixed behavior. M3 gated on these invariants |
| Interface and visual references | First A lacked troop/HP labels, active minimap and large action. B used a south pier, tower for yard and no hero. Chip hits could evict a trackpad player repeatedly | Redrew labels, timing, inset map, yard and marked body. Corrected west/east and zero immediate effect. Protect selection and disarm on imminent danger. Sticky All sites, keyboard focus and one-sweep access. Static checks are no substitute for the future blind review |
| Scope and feasibility | Too much before first expedition. Existing ferry chooses its own destination, not every producer. Rescue counter also counts infection saves | Split M1 safety before policy. Let polish finish after the slice. Defer broad menu redesign. Separate contextual defense from full M. Require matching real crossing plan and spent wagon ID. Do not add a second party system |

**中文摘要。** 现版与已发布分支的游戏树一致。首轮浏览器测试中按键释放过快，独立核查后只改测试，单项连过三次，全套 56/56，通过 290 项规则测试。性能、截图和双端联机来自本机，未验证实体 Mac 或跨网公平性。四项独立规划复核已纳入。先验证统一安全维修、营救回家与据点价值，再试有限扩军。默认不开建材、额外主力或延时。游戏代码、线上版本和原有本地资料均保留。

## Combat amendment · 战斗补充

Original planning checkpoint `ce-plan-v1` at `552640d8dd366aadd7bdf43ec78766c83e46afe9` remains recoverable. Use the new `ce-plan-v2` documentation checkpoint for implementation. It adds 98–100 (CE-24–26) and replaces the old handoff's starting point. No production changes. The baseline checks above remain historical, not a rerun of the browser suite for this amendment.

Two independent source audits traced the extra sword cue, dropped arrows, shared takeover attack and existing passive progression. Clarified soldier reload, ground-only control, release vs impact ownership, Hunter versus Orc hunter, and an accessible counter after an actual dash evasion as well as a parry. Eight scripted 100-per-side matches and an unchanged-rule renown threshold replay are summarized in [P2](CIVILIZATION-TESTS.md). These provide timing evidence only. There is no visual or balance validation of the proposed changes yet.

保留旧版规划标签。新实施从 `ce-plan-v2` 开始。先处理接管兵种与射击表现，再单独测试个人招式。8 局脚本只测现行晋级节奏，未实现新玩法。

## Resume here · 从这里继续

Implementation **not started**. M0 next. No CE gameplay, blind usability result or balance approval exists. For each increment append date, owner, branch, parent/checkpoint SHA, milestone and CE/TECH IDs, exact rule/experiment and comparator, files, commands, result counts, device/peer matrix, seeds, screenshots, p50/p95/worst, findings with severity, fix and independent retest, remaining uncertainty, default/rollback decision and next command. Keep a checkpoint reference in the following entry. Never overwrite evidence or report skipped hardware as tested.

| Step | State | Next proof |
| --- | --- | --- |
| M0 | pending | Reproduce control and instrumentation parity |
| M0a | pending | Role identity, readable shots, unchanged-balance promotion cues |
| M1 | pending | Safe sweep, automatic queue, actual repairs |
| M2 | pending | Family, front and visible return |
| M2b | pending | Earned personal moves and separate pacing trial |
| M3 | pending | Finite growth and independent loss ledger |
| M4 | pending | Contextual route, raid, threat and recorded admission decisions |
| M5 | pending | Full matrix, independent code/play/blind UI and closure |
