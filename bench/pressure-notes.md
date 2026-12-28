# Late-game worker pressure

[pressure.ts](pressure.ts) exercises the [N workload](../archive/docs/CIVILIZATION-TESTS.md) in Node using the same TypeScript simulation, seat projection, byte limit and frame validator as the browser worker. This is an authored throughput fixture. Use separate browser and pacing runs for actual play, transport, graphics and match length.

## Reproduce

Use Node 22.23.3 and the installed lockfile dependencies. From the project root, run each command separately. Keep the first pass and the repeat. Use three independent invocations without other loads for a comparison. Use fresh local labels for logs.

```powershell
node --import tsx bench/pressure.ts legal --warm
node --import tsx bench/pressure.ts jobs --warm
node --import tsx bench/pressure.ts 100 200 300 max
node --import tsx bench/pressure.ts growth growth-jobs growth-max --warm
```

For a three-run summary redirect the four command outputs respectively to `.local/ce/LABEL-legal-N.log`, `.local/ce/LABEL-jobs-N.log`, `.local/ce/LABEL-stress-N.log`, `.local/ce/LABEL-growth-N.log`, with N = 1, 2, 3 and a unique label. Run `node bench/pressure-summary.mjs LABEL` or supply multiple labels for a comparison. Displays median run percentiles, largest maxima, individual step p95s, p99s, overrun counts and setup / output agreement on the reported counters. This last check is weaker than trace parity.

An empty list runs all nine cases in that order. The first case in a new process includes first use of this combat scene after the preparation below. `--warm` runs the same scene again on a fresh Battle in the same process. Each pass prints its own JSON row. Later cases in the same process share JIT warm-up. Run individual cases in separate processes to compare cold starts. The default sample is 12 seconds of game time. `PRESSURE_SECONDS` accepts an integer from 2 through 16 for diagnosis.

Set `BENCH_TRACE=1` in a **separate** parity run. Hashes use the heroes (excluding life), camps, raw soldier state, reserve stocks, basin snapshot, tick and outcome on every publication. Soldier keys are sorted and undefined fields omitted to tolerate property layout changes. The repeat checks this trace when enabled. This check does not cover renderer output, private internals or particle equivalence. Trace runs allocate temporary JSON and distort timing. Unset the variable before benchmarking.

Set `BENCH_TAIL=1` to print the sixteen most expensive step indices and the advance and paired totals. `BENCH_PHASES=1` adds an instrumented diagnostic in [load-phases.ts](load-phases.ts). It wraps only this fixture's instances after staging. For each published step it records nested timings of before, maneuver, move and after, the navigation and world passes, target searches, horde spacing, admissions, production forecasts, full flow fields alive or newly observed, and the number of candidates returned by the unit grid. A reversal is a velocity turn beyond 90°. This can be legitimate, e.g. a charge direction changes. The maximum link count measures cell crowding after separation prepares its index. Probe times include probe cost. Confirm trace parity with `BENCH_TRACE=1` before interpreting these counters, then run uninstrumented for timing.

For CPU attribution, run one case with `node --cpu-prof --cpu-prof-dir=.local/ce --cpu-prof-name=sample.cpuprofile --import tsx bench/pressure.ts growth`. Give the profile a fresh name. `node bench/profile-summary.mjs .local/ce/sample.cpuprofile --battle` narrows it to the first sampled direct advance through the last sampled unpack. Add a positive number of milliseconds to examine the early part of that interval. Sampling and compilation make short windows approximate. For exact step indices use the tail log from a separate process.

## What is staged

- Growth uses the same three setups as legal, jobs and max. It starts from the 40 preset and drives the first and paid admission clocks until 250 base and 50 additional soldiers have joined each side. To clear staging areas it moves arrivals out of the way between batches. Before decoding either seat, refresh ground counts and production forecasts for the new tick. Advancing only the two recruitment clocks leaves the earlier wave prediction in the past. The real turn already refreshes it.

- Fixed 250, seed 127. Remove guards, invoke the normal occupation handler for the ten flags, then set Era IV and place physical structures at eligible plots. Industry and Arcane branch choices include a working secondary technique each. Construction plots and surveyed perimeters use the live map definitions.
- Workers are placed within reach to upgrade both home posts and both outpost defenses. Run two real 20-second wave intervals. The training grounds admit 38 and 12 more paid lives per side from reserves, verified against live production. Both sides start the fight at 300. Training chooses the actual roles and one major per army. This measures the fixed preset with training grounds. It supplies no extra free lives and makes no claim about the separate finite growth experiment.
- Complete all seven gate networks, 16 ordinary plots and six landmarks. Set the game clock to tick 37,500 and trigger an immediate stage IV Blood Moon. This bypasses the waiting time for the event, retaining normal spawning, AI, infection, warnings and damage.
- Send three 15% parties per side to the opposing outpost gate, opposing yard and Keep using the normal assignment loop. Stage the parties on their approaches. Place the remainder at the outbreak lanes and central bridge. Damage structures before assigning real repair requests and issue Charge. Both commanders use Auto, bash and rush. No state edits after sampling starts. Wounds, shells, actions, crew movement, breaches and deaths arise from the simulation.
- `legal` starts 12 jobs at the two yards, castles, training grounds and barracks. `jobs` starts one repair on every installed post including each wing, 123 on the opening geometry. These are simultaneous combinations of legal simulation states. The setup omits UI sequencing, travel to the initial battle positions and elapsed development time. It cannot estimate how often players face this combination.
- `100`, `200` and `300` change the opening creature count with the same 12 jobs. Keep the four callers. Remove surplus zombies using normal damage or add zombies using the real spawn handler to initialize each one's AI state. Their numbers evolve after the start. At 300, the bank infection limits initially suppress further bites. `max` combines 300 creatures and all jobs with retired zero-HP plots to fill the 160-record validator boundary. These four synthetic cases do not establish legal encounter counts.

## Read the counters

Arrays give p50, p95, p99 and maximum in that order using the bounded floor index. Timing is elapsed milliseconds on the Node thread. `sim` includes both commander inputs and advancement, `total` adds both seat projections on publication steps, and `even` restricts that total to the expensive 30 Hz steps. `pair` isolates paired encoding. `decode` times guest decoding. Every frame also decodes for the host outside the timers. In-process reads can still affect allocation and GC. `overruns` counts all steps slower than 16.67 ms. A default run has 720 steps and 360 publications.

`guestMbit` is projected guest application traffic per simulated second. It excludes actual congestion management, protocol overhead and return traffic. Peak byte counts are separate for each seat. `creatures` records the observed distribution. `actions` counts soldier records whose action tick matches the outgoing tick, including support actions. Peaks for bites, warning records (including cosmetic trails), shells and effects can occur on different ticks. Both packets must pass the real validator on every publication.

## M0 pilot and replay references

On 27 Dec 2026, the initial working protocol 18 build passed all six fixture integrity checks. Compare the two 12-second traces only with changes that should leave game rules identical. Both first and warm passes matched in `.local/ce/pressure-pilot-normalized.log`.

| Mode | Opening repair crews | Peak creatures | Peak bites | Peak shells | Ending army counts | Trace |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| legal | 12 | 239 | 59 | 23 | 196 / 108 | -831294685 |
| jobs | 123 | 262 | 60 | 22 | 199 / 157 | -1729123790 |

V8 samples in `.local/ce/pressure-pilot-jobs-12.cpuprofile` between the last preparation sample and the last measurement sample put 50.2% of time in `Routes.flow`. The 40-destination cache faced many simultaneous repair destinations. With only 12 crews, the largest inclusive groups were maneuvering, encounters and paired encoding. Raw first-run diagnostics under `.local/ce/pressure-pilot-*` included other browser work and are unsuitable for a release decision. For isolated timing evidence use the [implementation log](../archive/docs/CIVILIZATION-IMPLEMENTATION.md).
