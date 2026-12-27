# Civilization & Expansion · checkpoint log / 交接记录

**27 December 2026 UTC · planning history.** Read [the decision ledger](CIVILIZATION-PLAN.md) first. The earlier [implementation record](IMPLEMENTATION.md) and [published results](RESULTS.md) are historical evidence, not CE results. Current planning branch `feature/civilization-expansion`. Resolve the planning snapshot locally with `git rev-parse "refs/tags/ce-plan-v2^{commit}"` and compare with the exact SHA in the handoff. A tag names the content without embedding a commit's own hash in it. Do not move that tag.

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

Local implementation on `feature/civilization-expansion-playable` from `ce-plan-v2` (`952fa1127b9618014ae12139a346d49622bb9833`). Entries below the table record new evidence. For each increment append date, owner, branch, parent/checkpoint SHA, milestone and CE/TECH IDs, exact rule/experiment and comparator, files, commands, result counts, device/peer matrix, seeds, screenshots, p50/p95/worst, findings with severity, fix and independent retest, remaining uncertainty, default/rollback decision and next command. Keep a checkpoint reference in the following entry. Never overwrite evidence or report skipped hardware as tested.

| Step | State | Next proof |
| --- | --- | --- |
| M0 | in progress | Reproduce control and instrumentation parity |
| M0a | pending | Role identity, readable shots, unchanged-balance promotion cues |
| M1 | pending | Safe sweep, automatic queue, actual repairs |
| M2 | pending | Family, front and visible return |
| M2b | pending | Earned personal moves and separate pacing trial |
| M3 | pending | Finite growth and independent loss ledger |
| M4 | pending | Contextual route, raid, threat and recorded admission decisions |
| M5 | pending | Full matrix, independent code/play/blind UI and closure |

### M0 · Control, 27 Dec 2026 10:46 UTC · TECH-01/03/10

Verified origin, main/release tree equality, test ancestor, both local tags, worktrees and seven untracked files listed above. Created the implementation branch from the exact v2 tag. Read the assignment, handoff and complete ordered design set in both languages. Rendered both original SVGs in installed Chrome at 1152 × 720 under `.local/ce/concept-{a,b}.png`. Keep the off-centre live works panel and an optional full map with explicit commitment.

On the unmodified game, Windows, Node 22.23.3 from the local NVM install, npm 10.9.9, existing dependencies. `npm run build` including tsc passed (entry chunk warning). `npm test` passed 290/290, dense frame 49,314 B. Raw output under `.local/ce/before-{build,unit}.log`. Sandbox allowed HTTP but blocked WebRTC, so stopped the first browser attempt on a guest join failure. Reran both clients and local signaling together outside sandbox with `PLAY_CHANNEL=chrome npm run test:e2e -- --output .local/ce/m0-e2e`. That same join and live orders test passed. Full run pending. No public signaling or deployment. Next collect control pacing, transferable attack identity, saturation and paired Chrome evidence.

### M0 · Gameplay control & measurement · 27 Dec 2026 11:00 UTC · parent 952fa11

Full installed Chrome 159 suite **56/56 in 13.6 min**. One Windows 10.0.26300 host, Ryzen 7 7800X3D, 16 logical threads, 33.4 GB RAM. No human, second machine, Mac, real trackpad or WAN involved. Two separate headless Chrome processes per scripted play (1440 × 900 host, 1280 × 800 guest, 1×, loopback signaling 4390/91 and 4394/95). Inputs only through normal controls, fixed map seed and observed worker state. Production `node bench/play.mjs local 100 377 swap flank` (zh host) and `node bench/play.mjs ce-before-field 100 127 normal field` (EN host) completed, camp kills by Red at 308.60 and 317.85 s, rematched on each. First 12-body ferry raid cost Red its yard but Blue later lost both production and most of its field. Second opening built two village barracks, both majors deployed, Blood Moon, Blue lost its settlement under pressure. Sampled B/F management ~0.6–1.3 s each in these particular scripted routines. Inspected .local/v1/{local,ce-before-field}/{boarding,finished,takeover,majors,result}-<locale>.png as applicable, especially the rank line without progress and allied overlap with the player marker. Performance from these concurrent gameplay passes is excluded from gates.

TECH-01, 03, 10 probes in bench/{browser-bench,browser-summary,match,fortifications,play,pace,journey,ce-report}. Percentiles, separate paired encode, decode, allocations and actual guest bytes, retained role/era/capture trajectory, browser key receipt/release & rAF, rematch. Existing engagement definition unchanged. First 27 rows of .local/ce/before-pace.jsonl from `npm run pace -- <40/100/250> 127 [tactical]`, ordinary and tactical. Among 8 actively steered games per size, both sides had 2+ qualifying exchanges in 5/8 each. Per-side repeat 12/16, 12/16, 11/16, median duration 394.55, 413.4, 458.8 s. Rank IV before midpoint for 11/16, 14/16, 14/16 respectively. Single seed, scripted sides correlated. Idle charge at 250 reached IV with 1 vs 0 live, exposing the attrition issue. 'First combat' is a team HP event, can be wildlife. Separate confirmed PvP and personal participation. 32-map audit and rank replay pending.

Agent baseline body probe (.local/ce/body-baseline-scenes, body-baseline-extra2). Inspected catapult/fire-en-US.png, both siege engines show a sword arc. Controlled artillery/catapult dealt 27/24 immediately vs actual AI 1.37 s shells. Of 40 controlled bow lights in a crowded fixture 40 generic arcs and zero attributable trails. Natural 100v100 knockout 736 → Hunter 42 HP, shot tick 750, K 771, return 2536. Agent network baseline `node bench/link.mjs before 250` (.local/ce/link-before/summary.json), protocol 17. Two Chrome processes on this PC. Across 3,018 publications, zero shared-state mismatches. Worker publication to guest frame p95 in ms 32.7 direct, 91.6 at 50/8, 115.8 at 100/8, 125.4 at 100/4, **2,641.6 at 200/2**, 650.1 / 1,018.4 with 1/3% transport loss at 100/8 (RTT ms / Mbit/s). Actual CDP freeze on both seats, 45.4 s grace, complete loss pulse recovered in 244 ms. High severity findings on v17, duplicate Pin toggles back, late Hold overrides Charge, old Pin crosses rounds and limited network misses feedback. Reproduce against versioned receipts and bounded flow. No balance change. Next isolate performance on a frozen control, then validate transport.

Pre-commit checks `npm run build`, `npm test` passed (294/294 including the four isolated delivery tests in progress, unchanged 533.70 kB browser entry). Additional strict tsc on new TS benchmark files passed. This first commit only adds measurement and the log. The unconnected protocol module remains for the following commit.
