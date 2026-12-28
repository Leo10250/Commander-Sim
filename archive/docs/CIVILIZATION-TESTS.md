# Evidence required before adoption

[简体中文](CIVILIZATION-TESTS.zh-CN.md) · [Plan](CIVILIZATION-PLAN.md) · [Rules](CIVILIZATION.md) · [Budget tables](CIVILIZATION-TECH.md). These are proposed decision thresholds. **No CE playtest result yet.** A scripted opportunity is not player enjoyment.

## Every milestone

Record commit, seed, versions, toggles, hardware, OS, browser, viewport, language, refresh, channel, seat, network, time and population. Archive selected small screenshots, failure/retest evidence and numeric summaries, keep bulk artifacts local. Log before moving on. Use clean practice and **two real independent browser clients** in actual games, EN host and zh-CN guest then reverse languages, orders, styles and host responsibilities. Include an unaided opening and finish a match each way. Show input, camera, fight, outcome and rematch. Fixtures accelerate rare states, never substitute for playing. Do not automate an outcome by writing game state. Bootstrapping isolated, disclosed fixtures is acceptable.

1. Freeze baseline. Change one variable per matched run with seed, branch, policy, stats and commands held constant. Synthetic clocks only in deterministic rule tests. Repeat benchmarks three times without other loads. Compare equal workloads side by side.
2. For each affected feature run targeted unit, state validation, existing regression and browser tests, P, U and N smoke on both seats, one 250 stress pass, then the milestone cases. Before each checkpoint pass build and unit suite, fix substantial defects and independently retest. At M0 and M5 run full browser suite, benchmarks and N matrix. New controls need full U. Document exclusions and blocked hardware, never fabricate evidence.
3. For balance decisions compare sizes 40/100/250 at 127, then G against matched fixed presets. Use seeds 127, 377, 1, 17, 63, 101, 811, 2027 and both seat orders for the deciding comparisons. Include equal-loadout rush vs growth, expansion vs defense, explore vs rush, auto fighter vs planner and both attacking. Spot-check identical policy symmetry across the audit set. Record counts, median, p95, maximum, paired deltas, denominators and unresolved outliers. Shared-match sides are correlated. Small samples identify risks, never prove fair win rates.
4. Treat reproducible desync, exploit, lost commands, inaccessible options, broken locale, unintuitive core tasks, unintended spending, unanswerable wipes or repeatable budget violations as blockers. Reproduce on control, fix and independently rerun the failing scene plus adjacent cases. Preserve working defaults if a challenger fails. A human product decision may wait, the remaining executable validation may not.

### Existing commands

Use Node ≥22.12 (reference 22.23.3), lockfile and a free local test port. `npm ci` only when dependencies need installation. Use installed Chrome via `PLAY_CHANNEL=chrome` or install Playwright Chromium. In PowerShell set `$env:PLAY_CHANNEL='chrome'`. Run sequentially from the root, no deployment. Use unique benchmark labels. Preserve existing captures. Check the browser harness's local server prerequisites before running.

```sh
npm run build
npm test
npm run test:e2e
npm run bench
npm run bench -- --stress
node --import tsx bench/fortifications.ts
node bench/browser-bench.mjs ce-before 40 100 250
node bench/browser-summary.mjs ce-before
node bench/play.mjs local 100 377 swap flank
npm run pace -- 40 127
npm run pace -- 100 127
npm run pace -- 250 127
npm run pace -- 40 127 tactical
npm run pace -- 100 127 tactical
npm run pace -- 250 127 tactical
npm run pace -- 100 audit charge-charge equal
```

Adapt the harness for 40 summary, 400 stress, growth and additional policies with explicit test-only options in M0/M3. Today's 400 timing used an extended local probe. Current stress command covers 1,000. Never expose invalid sizes through real rooms. Re-run after a change under different labels, do not pool before and after.

## Scenario gates

### P · warrior and opponent

Play at manual mouse and keyboard/trackpad Auto. Find hero in 250 melee, aim freely, alternate J tap/hold, K early block and perfect parry, Space through infantry but into a wall, Q interrupt, E personal ability or one-use device, R horn. Verify tells and hit feedback with reduced motion and no audio. Confirm stamina cost, dash recovery, weapon feel, no lost inputs in panels or hidden Follow boost, Hold leash, Charge, 4 pin, Shift march, long-1 recall. Kill commander in a squad, play archer, lose that body and then all bodies. Orders work, timer unchanged and only camp or time ends battle. Check recovery, veteran persistence within round, real major training/return, direct and flanking siege.

AI uses same worker/training, discoverability, capture, budget, ETA and recovery limits. Trace decisions on a threatened producer and approach, path failure, desperate home and idle target. Require legal commands, no starvation loop, no repeated stale orders and no free resources. Alternate combat and development preferences. No mandatory menu action or second army to remain viable. Record rematch willingness and when attention leaves the hero.

### H · home and maintenance

Compare manual control with assistance from the same damaged state at three sites. Test sweep when off, repeated sweep and priority, auto on/off mid-job, absence of eligible crew, builder speed, manual interruption and real travel. Destroy yard, gate wing, captured tier, incomplete original and active technology. Lose and regain ownership during travel, occupation, repair and last tick. Damage the far segment. Confirm no 22% scaffold before arrival, no duplicated wing, collision, free upgrade, instant camp protection, mine use, milestone award, crew or health. No auto-healing camp. Verify batch upgrade opt-in and eligible post revalidation. No accidental demolition. No old order after surrender or rematch. Confirm completion and same delays on reconnect.

Use B anywhere and F at a plot. Inspect slot at 0/1, 1/1 and III 1/2, home 3/3, Keep, ferry, ruin, linked wing and separate landmark. Test branch commitment canceled, delayed, raided and completed. Inspect owner/era architecture, one repaired scar and two same-era cities with different histories. Exit when a player can identify cause, repair **all** with zero site changes and ≤1 action after opening, and fight without visits. If informed testers still hit full plots without a useful alternative in ≥3 of 8 observed developed towns, compare +1 physical plot with a distinct legal choice only. No automatic slot expansion from frustration with a hidden rule.

### R · travel and protect

Play guard fight and remote squad capture, disputed last frame, second capture, recapture, no qualifying rider, no wagon, simultaneous guest observation. Count beneficiaries, actual cavalry, family mark, veteran, Chronicle, V vs ordinary payout, lost opportunity and time to reach each bank. Toggle residents off and zoom away. Digests identical and no killable decoration. Compare open names to public leads without implying concealment. If at least half of eight paired openings are uncontested mirror errands, try the authored crossing pair and retest. A first-time player should describe a specific change at home and one reason to return. Require at least one genuine choice to detour or contest in observed paired play.

Compare prior rally safety vs village evacuation tail on the same due wave. Attack during production, flee, sustain, break contact, recover and raid again. Count exactly rerouted recruits and seconds to the same front. Lose every external flag, recover a worksite or threaten camp by alternate road without buying anything. Reject extra delay if no wave changes, if it silently double-penalizes or if all paths collapse after one raid.

### G · lasting losses and late fights

For each admission log tick, side, unit ID, slot, serial, source, reason, location, blocked cause, balance and effective cap. Reconcile distinct living bodies (including possession, crews and wounded counted once) = opening + first joins + successful paid admissions − irreversible deaths/other explicit removals. Log conversions and crew transformations separately. Reserve open + actual production and any legal grants − paid admissions = closing store. Verify the four [arithmetic cases](CIVILIZATION.md) in an isolated no-travel model, then report divergence in real combat.

Test stock full, empty and fractional, two recruits due at 17.99/18 s, 20 s wave, first/paid simultaneous, both routes occupied, forward safe/unsafe, yard down/repaired, zero survivors, 300 living, training loss/regain at high IDs, captured major, possession and phase shift on a single tick. First-entry stream ends forever at #250. Lose a fixed cohort of 30 at equal pressure immediately before and after exhaustion. Record powered-down yard vs intact, at +10/20/60 s, time with ≤1 active fighter, post-victory pressure and actual replacements. No paid death within 18 s or debit without arrival. Reject rate if defeated line regains >half of a 30-person loss **at the fight** in 20 s without retreat or staged allies, or an eliminated force refills immediately. A/B staged three per 10 s separately or return to fixed. Track the slope at exhaustion and total time with no troops.

Compare **all** sides and sides reaching IV. Use [engagement observer](../../bench/engagements.ts) unchanged for control. Advanced participant actually trades in a contested area, both sides act, ≥5 active seconds and ≥5 s span, new fight after ≥10 quiet seconds. No counting two simultaneous fronts twice for one player. Record first deployment, time remaining, actual survival, opponents hit and player participation separately. Seek ≥2 such fights for ≥2/3 of sides in matched active-play trials, no worse repeat rate than matched tactical control, and both participants experiencing two in paired deliberate play. Require a real clash involving ≥100 living fighters on **each** side in a non-staged growth game, record peaks at contact. Low-casualty controls should approach 250. If either fails report why, keep G opt-in or remove broken preset. Track both game-wide and direct late encounters. Never use timing alone to enable X1 or another major.

### M · military choices

Repeat the same encounter with only core orders, T and then M. Guard a threatened village, redirect to raid, reinforce, recall, march, retarget and cancel by keyboard and trackpad. Use three parties and a pinned rear line. Check displayed vs actual selection, ineligible crew, 10/15/30/50%, 230 ms tap boundary, blur, sticky panel, no send on replacement and ground shortfall. Verify automatic raid retreat and guard persistence. Record wrong or abandoned orders and how many changed a fight.

From both banks compare bridge, gate breach, ice and ferry to the same working yard with the same eligible party. Less than quorum, pressure while boarding, partial boarding, 20-seat cutoff, frozen river thaw, worker detour, lost pier, changed target serial, landing fallback, expired route, low stock, empty waves. Show ETA as range if absolute error >max(3 s, 25%) on >1/5 of ten unopposed journeys. Reject route advice if it points to a different producer. Record missed actual output, redirected bodies, time offline and what the enemy could do. Require at least one mutual counter, no teleport outside current boarding and no need to use a squad to win.

### W · world and finish

Cover every draw naturally when possible and in separate controlled scenes. Overlay active siege, hero loss, epoch and office choice, existing hazards and warning. Do not enable simultaneous catastrophes for a test. Across bands, compare ignore, intercept callers, protect production and exploit enemy distraction. Measure cue-to-action, civilian return, losses, infection conversions, damage and safe alternative. Validate paired warning and stage, no spawn camp/last neutral finish. Players can name one threat and respond, and interception must materially reduce losses or downtime. Record offscreen interruption. Lower only the failing public band if competent defense still cannot protect either depleted side.

Keep immediate camp victory, finish at zero exterior flags held, compare turtling and rush. Record by seed why the loser could or could not return. Count timeout, final 120 s contested activity, breaches, pressured camps, ability to act, desire for rematch. If ≥20% of at least 20 matched games time out behind unbroken defenses while siege counters function, try the optional Keep ram. Reject if it becomes compulsory or the leading team always captures it. Separately consider 25 minutes only if ≥20% of 20 games time out **during active pressure** and players want more. Require extra substantive fights or actual camp finishes without increased inactive tail. Never change both together. Otherwise keep 20.

### E · optional economic branch

Start with no price. To admit C require correct understanding of the alternatives and the same first purchase in ≥75% of 16 balanced openings despite varied opponents with players reporting no meaningful cost. Retest benefit/placement first. No human feedback means continue with D and record trigger pending. If opened, replay the [economic probes](CIVILIZATION.md), then physical play with defense, rush, exploration, material expansion, capped storage, repeated raids, complete loss of external territory and combat-only play.

For every tick check opening + gross income + claimed once − spill − committed spend = available + escrow. Exercise simultaneous last coin, duplicates, rejected receipt, stale order, cancel before/after start, blocked route, interruption, ownership swap, unfinished capture, demolition, full storage, resume, desync recovery and tampered price. Reconcile both ledgers with host. Check stock-empty duration, interest in reachable sites and whether the poorer side can still launch a credible counterattack. Cache comparison only if waiting for <10 blocks useful play >30 s cumulatively in ≥1/4 of C trials. Keep C only if decisions diversify, no dominant opening or bank lead locks victory, no compulsory collection, ≤1 required economic interaction/minute, median management ≤10% of active time and fighting specialists remain competitive. If one style loses ≥75% across 16 side-swapped games, diagnose rather than promote. These are screening thresholds.

### N · multiplayer and performance

- Test actual room creation, invite, join by typed code, wrong version, seat taken, readiness, interrupted input, result, reload and rematch. Interrupt during warning, repair, crossing, purchase, branch lock, hero switch, capture and final frame. Reconnect within and outside grace, suspend both host and guest separately, reconnect with full digest and current held-state safety. Log host departure honestly.
- Test local direct then inject data-channel or link impairment, never assume HTTP throttling covers WebRTC. Verify measured RTT and throughput. Compare 0, 50, 100 and 200 ms RTT with jitter, 8/4/2 Mbit/s, queue pressure, 1–3% loss at transport, explicit app drops, duplicate/reordered commands and missing snapshots separately. Ensure no diverging shared state, event replay, delayed burst, stuck attack or double spend. Record bytes per type, skip count, peak queue, frame age, recovery and terminal delivery. At saturation use the real packet cap and test boundary ±1 and malformed payloads. Separate host-only state from legitimate seat-specific differences.
- Profile 0/40/100/250, growth 40→300, stairs, min/max zoom and M, dense siege and six parties. Include 10 active sites, all legal jobs, active routes, nodes, decorations, 100/200/300 visible resident stress, near 160 structure records plus hundreds of purely decorative shapes, wildlife and 100/200/300 combined creature load incl. a staged Blood Moon. Compose legal combinations before synthetic limits. Track out-of-scope transport or larger maps only as estimates. Compare 400/1,000 isolated worker probes, no gameplay claim. Budget frequent and worst legal together.
- Three repeated 20-minute games or soak equivalent, measure worker phases, host and guest CPU, rAF p50/p95/p99/max, actual frame misses, heap/GC, batches, texture use and GPU time where supported, render and encode/decode separately. Report unavailable counters. Use [numeric gates](CIVILIZATION-TECH.md). Separate Windows local two browsers, artificial impairment, physical M1 Max trackpad and real internet. No paid infrastructure or public testing without authorization.

### U · learnability and independent review

Use timed unaided goals, begin when actionable. Record correct interpretation aloud or as a written prediction **before** clicking. Measure wall time, clicks/backtracks, losses caused by UI, wrong confirmations and unaided recovery. These are hypotheses. Aim for ≥80% unaided correct within each limit, ≤10% wrong attempts and zero irreversible accidents. For n<5 report individual results, fail unresolved critical tasks and avoid percentage conclusions.

| Goal | Target seconds |
| --- | --- |
| Locate own equal-size body / name camp objective | 2 / 8 |
| Current era and next gain / distinguish world stage | 5 / 8 |
| Tell current output and optional balance/income / explain waves vs new arrivals | 8 / 12 |
| Find a useful building and order it remotely / explain full or unavailable | 15 / 8 |
| Find a real upgrade and predict the change / sweep all sites | 10 / 5 |
| Notice threatened producer / act on incoming Moon before impact | 4 / 8 |
| Defend or raid / change or cancel mission | 12 / 6 |
| Return to hero with no stray input | 1 |

Test both languages, keyboard only and trackpad Auto, 1152×720, 1280×800, 1440×900, 1512×982 and 1920×1080 CSS px, both zoom limits, M and browser 90/100/125% (additional 150% stress). Inspect screenshots at normal size for clipping, small text, contrast, localized line breaks, icon meaning, overlaps, focus, accidental movement, notification collisions and central visibility. Check cues with muted audio, no color and reduced motion. Measure target size. Preserve a failure and fixed screenshot pair with inputs and exact reproduction.

**Three independent passes on the integrated build.** Code reviewer audits authority, correctness, combat, AI, life accounting, payments, localization, focus, performance, maintainability and gaps. A separate gameplay reviewer actually plays AI and two browsers, evaluates homecoming, discovery, raids, pacing, responsiveness, fatigue, repetition and another round. A third fresh reviewer with no implementation/design context gets the running game and goals only. No docs, controls or coaching before committing first impressions, misses, hesitation, icon guesses, excess text, hidden features, errors and screenshots. Then compare with intended rules. Cover menu, lobby, commander, combat, B, economy, territory, T/M, eras, events, takeover, endgame and rematch in both locales and input styles. A fresh second locale observer is preferable. Fix material findings, independently replay them, and repeat a blind follow-up with a fresh observer. Identify agents vs humans. Do not call a functional script a blind review.

**Log schema.** Per round/side log first deliberate action, combat, PvP, order, build completion, first resource encounter or N/A, rescue, era II/III/IV, first advanced deployment, active late seconds, distinct fights, actual deaths and re-entry, peak contact strength, territory flips, wave effects, economic advantage, required touches/min, panel seconds, misunderstood commands, outcome/time, decisive action and desire to replay. Store rationale and next experiment in [the log](CIVILIZATION-IMPLEMENTATION.md).

## Frontline combat additions · CE-24–26

### P1 · body identity and shot readability, after M0

Start with a natural death. For less common units use documented setup-only fixtures, capture the real transfer, fight, return and next AI action in motion. Compare before/after matched input and count each accepted shot, actual hit tick, time to ready and visual event. Test manual, Auto, keyboard only and pointer. Test both perspectives, EN/中文, melee at fixed 40, 100 and 250, min/max zoom and M3 growth retest. Include muted/reduced-motion, Blood Moon, walls, allied spam, skipped snapshots, reconnect and a new body before impact.

- Enumerate every ground kind. Compare direct control with its real AI role. Cover melee hunter vs orc hunter, short-range motor raider, mounted bow, first-hit arrow, missed shot, shield, pierce, gun, spell, ram, shell, healer and all ground majors. Exclude air. Verify every release matches its actual origin, direction, primary verb, sound, damage and blocker. No spurious blade cue, no hidden double damage. Guard, parry, dodge and Q remain usable without skipping reload. Test K at range without remote melee stun. No retained E/R or commander modifiers.
- At ≥22 ambient effects and over both trail budgets, capture sequences of 20 player shots per seat. All accepted controlled shots must yield a legible start and actual endpoint under normal delivery. No lost actionable warnings or fake arrival intervals. Under snapshot loss retain current threats and recover recent cues within their lifetime, never replay stale hits. Blind pass with no labels must identify at least 9 of 10 directions and 8 of 10 hit/block/miss outcomes. Verify with recorded frames and input logs.
- A moving victim can leave the locked shell area. Prove exactly one delayed impact, area hits, structural damage, firing over eligible cover, ram striking a gate and no double camp damage. Interrupt before commitment, saturate warning capacity, kill/return/repossess after release. Rejected fire consumes no reload, completed shots cannot be reset by dodge, guard, reassignment or reconnect. Preserve countdown, group, HP, pending effects and merit across all cases. No idle spam of repeated failed orders.
- Exit on P/U/N, no mismatch and actual first-time play identifying an archer, engine and healer by their actions within two uses each. Inspect both sides of a real siege. Record whether a soldier can influence a battle without players preferring deliberate commander death.

### P2 · personal growth, before M3

**Baseline observation, not human data.** On unchanged game code at 552640d, ran the existing [pace policies](../../bench/pace.ts) at 100 per side, default sword/mail/Guardian, mixed routes, immediate choices, seeds 127 and 377. Blue rush, escort, village and counter vs practice AI on each. Instrumented in memory only. After each advance record the first tick each side reaches each mastery threshold, divide by 60, round to 0.1 s. Repeat tracking cumulative renown at candidate thresholds without changing gameplay. Use both sides, including AI. Eight games, 16 correlated side observations. Median match 402.1 s.

| Crossing | Reached | Median seconds among those reaching | Before half-time |
| --- | --- | --- | --- |
| 6 / 16 / 32 current | 16 / 16 / 16 | 2.6 / 47.4 / 119.0 | 16 / 14 / 13 |
| 12 / 24 / 64 observed only | 16 / 16 / 15 | 26.3 / 78.1 / 184.1 | 14 / 14 / 9 |

Twelve reached rank II at 2.6 s. Rank IV ranged from 24.1 to 208.1 s. Repricing alone risks shutting out a player. These are crossing times in unchanged fights, **not** the outcome of playing with altered bonuses.

1. Separate existing balance, visible cues alone, then each technique substitution at 6/16/32. Only after that compare 12/24/64. Never change army growth, horn income, events, clock and personal pacing together. Track threshold sources, time within each rank, overlap with era/site/kill notices, opportunities, successful use, opponent responses, snowball, early camp outcomes and trailing recovery. Compare both sides of similar fights under each condition with roles swapped.
2. Test exact thresholds, multi-rank gain, parry/dodge prime and expiry, J miss/cancel/Auto, Q style lockout, original Q, R and loaded E, no recursive triggers or extra structure damage. Check all six weapons, armor and five specialties. Test commander death during selection, repeated takeover, return, guest resume and fresh rematch. No repeated toast or retained power on a soldier. Practice uses identical rules.
3. Require a player to identify the next personal change separately from era within 5 s and demonstrate two earned differences in two actual fights. Include an Auto player who never opens I. If that player sees no change before R, revise rank II's accessible trigger and retest. Separate blind observations from coached tasks. Aim for the first meaningful promotion in the first minute and the last near midgame, with at least 60 s to use it for ≥75% of all sides in paired active trials. Flag any sustained additional rush, body-control or first-lead advantage. Preserve current timing if failed, revise weak techniques independently. Report adoption per rank. Run P/U/N again after M3 and during M5.
