# M4 · The cost of a second front

[What the orders did](ce-strategy.md) · [Threats](ce-world.md) · [How games ended](ce-finish.md) · [M3 control](ce-growth.md) · [Budgets](../CIVILIZATION-TECH.md)

The standard 250 benchmark needed **3.956 ms at p95** on the worker including both encodes, with 5.067 Mbit/s of guest payload. In local Chrome the slowest client’s p95 from Pin to the next frame showing the change was **46.2 ms**. The limit case was the first encounter with 600 troops, walls and a full Blood Moon. One of three fresh processes exceeded the two worker timing targets in that scene.

Windows 11, Ryzen 7 7800X3D, Node 22.23.3, local Chrome 159, roughly 144 Hz. Same PC, no physical Mac or WAN. Three sequential runs on frozen sources. `ce-muster` is the M3 reference at v24. `ce-campaign` is v25 with [the two-post ferry symbol](../../../src/view/cartography.ts), before the optimization trial below. Each quantile is the median across runs. Worst is the largest single sample. Times are milliseconds. The three counts in the overrun columns are in run order.

## Matched worker runs

The [match](../../../bench/match.ts) runs each supported size for 60 seconds with AI, a scripted human seat, accelerated development and an outbreak. Growth here measures the opening. The 400 and 1,000 cases are exploratory, 30 seconds each, with no decoder. [Fortifications](../../../bench/fortifications.ts) reports only the 360 publishing turns per case at fixed 250. Six means three active parties on **each** bank. Both groups include paired seat encoding. The guest’s separate decode and the Node heap sampled once per second appear below. Process heap includes the harness and carries over between sizes.

| Match | M3 p95 | p50 | p95 | p99 | Worst | Δ p95 % | Peak B | Steps >16.67 ms | kbit/s |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| worker/0 | 0.06 | 0.021 | 0.057 | 0.098 | 2.745 | -5 | 1101 | 0/0/0 | 202 |
| worker/40 | 1.143 | 0.437 | 1.152 | 1.461 | 4.674 | 0.79 | 15256 | 0/0/0 | 2847 |
| worker/100 | 1.804 | 0.63 | 1.746 | 2.124 | 4.794 | -3.22 | 22763 | 0/0/0 | 4058 |
| worker/250 | 4.093 | 1.051 | 3.956 | 4.893 | 13.298 | -3.35 | 32160 | 0/0/0 | 5067 |
| worker/400 | 6.897 | 2.763 | 6.705 | 7.841 | 16.15 | -2.78 | 35317 | 0/0/0 | 5292 |
| worker/1000 | 14.707 | 7.758 | 14.575 | 17.996 | 38.231 | -0.9 | 49730 | 20/35/33 | 8829 |
| worker/growth | 0.884 | 0.44 | 0.945 | 1.115 | 2.017 | 6.9 | 15466 | 0/0/0 | 2935 |
| defense/open | 3.79 | 2.228 | 3.913 | 6.411 | 22.282 | 3.25 | 10866 | 1/1/1 | — |
| defense/follow | 4.715 | 3.145 | 4.881 | 8.242 | 26.786 | 3.52 | 16700 | 1/1/1 | — |
| defense/charge | 4.934 | 3.249 | 4.992 | 7.18 | 14.431 | 1.18 | 16869 | 0/0/0 | — |
| defense/six | 4.477 | 3.077 | 4.339 | 7.523 | 16.148 | -3.08 | 17927 | 0/0/0 | — |

| Worker | Sim p50/95/99/max | Pair p50/95/99/max | Decode p50/95/99/max | Heap MiB p50/95/99/max |
| --- | ---: | ---: | ---: | ---: |
| 0 | 0.009/0.025/0.047/2.035 | 0.023/0.048/0.079/2.74 | 0.013/0.029/0.045/0.397 | 18.387/21.915/22.349/22.5 |
| 40 | 0.259/0.854/1.116/4.464 | 0.251/0.375/0.482/1.592 | 0.208/0.321/0.397/2.74 | 23.27/29.72/30.291/31.685 |
| 100 | 0.382/1.445/1.741/4.397 | 0.283/0.416/0.478/1.15 | 0.253/0.391/0.452/1.195 | 35.187/43.775/45.304/45.92 |
| 250 | 0.772/3.393/4.28/12.262 | 0.435/0.682/0.754/1.231 | 0.4/0.659/0.739/2.336 | 42.167/50.479/52.282/52.29 |
| 400 | 2.574/6.125/7.226/15.643 | 0.4/0.71/0.794/2.576 | — | 45.955/52.719/55.152/55.923 |
| 1000 | 7.373/13.906/17.269/37.432 | 0.501/0.811/0.955/1.211 | — | 51.8/59.455/61.373/62.254 |
| growth | 0.273/0.652/0.815/1.678 | 0.224/0.332/0.391/1.007 | 0.235/0.367/0.463/1.281 | 60.125/66.805/67.779/68.541 |

## Maximum combined pressure

[Procedure, geometry and command lines](../../../bench/pressure-notes.md). Each 12-second run contains 720 advances and 360 paired publications. Both seats have to decode. The legal scene and the growth equivalent start at 300 on each side with a tank against a wizard, 10 sites, 123 structures, 94 wall sections, 12 jobs, six parties and 204 creatures. Fixed 250 paid 50 extra lives from its starting reserves. Growth reached 250 first lives and 50 paid lives with two recruits left. The two fights then diverged. Fixed finished at 182 / 106, growth at 156 / 123. Each respective opening, ending and recorded action count matched M3.

Jobs starts repairs on every installed building. The numbered rows vary the creature count artificially. Max adds retired records up to 160. First means the first pass through that particular fixture. Legal, jobs, 100 and growth each begin a separate process. The other first passes share compilation work with the preceding case in their group. Warm reruns the same scene in the same process.

| Pressure | p50 | p95 | p99 | Worst | Δ p95 % | Pair p95 | Decode p95 | Peak B | Overruns |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| legal/first | 2.841 | 8.711 | 12.692 | 53.1 | -2.9 | 1.528 | 0.833 | 32556 | 4/4/3 |
| legal/warm | 3.038 | 6.593 | 7.93 | 16.378 | -0.7 | 1.077 | 0.712 | 32556 | 0/0/0 |
| jobs/first | 3.395 | 8.987 | 12.724 | 47.568 | 0.1 | 1.399 | 0.873 | 33129 | 2/2/3 |
| jobs/warm | 3.243 | 6.354 | 7.764 | 18.766 | 2.4 | 1.101 | 0.735 | 33129 | 1/1/1 |
| 100/first | 2.722 | 7.985 | 12.133 | 42.456 | -4.2 | 1.257 | 0.753 | 27281 | 3/2/2 |
| 200/first | 3.299 | 6.021 | 7.746 | 20.588 | -1.8 | 1.058 | 0.728 | 32330 | 0/0/1 |
| 300/first | 3.256 | 6.325 | 7.386 | 12.13 | -3.8 | 1.074 | 0.695 | 35028 | 0/0/0 |
| max/first | 3.752 | 7.452 | 9.29 | 23.41 | -3.1 | 1.278 | 0.87 | 37991 | 1/1/1 |
| growth/first | 3.187 | 9.974 | 12.872 | 49.157 | 5.5 | 1.544 | 1.292 | 33003 | 3/6/3 |
| growth/warm | 2.967 | 6.769 | 7.613 | 19.034 | 0.7 | 1.105 | 1.01 | 33003 | 1/0/1 |
| growth-jobs/first | 3.427 | 6.497 | 8.059 | 20.088 | -8.3 | 1.071 | 1 | 33178 | 1/1/1 |
| growth-jobs/warm | 3.379 | 6.712 | 7.808 | 14.879 | 7.4 | 1.1 | 0.969 | 33178 | 0/0/0 |
| growth-max/first | 3.775 | 7.529 | 8.63 | 13.088 | -8.6 | 1.2 | 1.075 | 38308 | 0/0/0 |
| growth-max/warm | 3.825 | 7.242 | 8.857 | 19.094 | -3.4 | 1.225 | 1.025 | 38308 | 0/0/1 |

Growth first p95 was 8.850 / 10.815 / 9.974 and p99 was 12.663 / 15.947 / 12.872. Fixed legal first p95 stayed between 8.518 and 8.859. No repeated 20% rise over M3. The 53.1 ms maximum is still a visible hitch risk. The largest staged packet was 38,308 B, below both 54 and 60 KiB. Continuous raw guest production reached 7.700 Mbit/s in the growth assault and 8.886 in the synthetic maximum, before transport overhead and backpressure. An 8 Mbit/s link has little headroom in that assault.

## Paired Chrome and combat input

[Browser run](../../../bench/browser-bench.mjs) with two independent perspectives. Pin, rAF interval and M3 Pin show p50 / p95 / p99 / max. The last two timings are time to worker and release to visible change. All 576 Pin probes arrived. The rAF interval can include repeated simulation frames. These times exclude hardware input and display latency.

| Client | M3 Pin | Pin | rAF | Worker / release p95 | Missed / attempts |
| --- | ---: | ---: | ---: | ---: | ---: |
| 40/host | 24.4 / 39 / 39.5 / 46.6 | 18.7 / 33.3 / 34.2 / 39.4 | 6.9 / 7 / 7.1 / 13.9 | 0.4 / 32.3 | 0 / 72 |
| 40/guest | 32.3 / 45.9 / 46.1 / 47.1 | 26.2 / 41.3 / 43.4 / 46.2 | 6.9 / 7 / 7.1 / 13.9 | 7.8 / 40.6 | 0 / 72 |
| 100/host | 22.8 / 37.1 / 37.8 / 40 | 20.4 / 38 / 40.2 / 45.5 | 6.9 / 7 / 7.1 / 14 | 0.6 / 37.5 | 0 / 72 |
| 100/guest | 28.6 / 42.8 / 48.9 / 53.6 | 26.7 / 42.8 / 46 / 47.2 | 6.9 / 7 / 7.1 / 13.9 | 7.5 / 42 | 0 / 72 |
| 250/host | 21.7 / 41.5 / 42.2 / 42.6 | 23 / 38.6 / 45.9 / 47.3 | 6.9 / 7 / 7.1 / 7.2 | 1.5 / 37.8 | 0 / 72 |
| 250/guest | 32.2 / 44 / 48.3 / 48.4 | 31.7 / 46.2 / 49.2 / 49.4 | 6.9 / 7 / 7.1 / 7.2 | 7.8 / 45.6 | 0 / 72 |
| growth/host | 20.1 / 35.9 / 40.7 / 40.7 | 22.2 / 37.9 / 40.7 / 45.3 | 6.9 / 7 / 7.1 / 13.9 | 0.6 / 36.9 | 0 / 72 |
| growth/guest | 24.9 / 41.1 / 41.2 / 47.2 | 27.7 / 41.2 / 45.4 / 45.8 | 6.9 / 7 / 7.1 / 7.2 | 7 / 40.7 | 0 / 72 |

## The battlefield at each zoom limit and under M

In [three rotating orders](../../../bench/overview-bench.mjs) each side held position for 7.35 s in each view. Both browsers at 1280×800. Start is the lobby setting. The growth game still had 40 per side. Both seats alternated 30% and 15% in M, 36 changes per seat per setting. This measures the selection itself. Only confirming the order requires a trip to the host.

Main is main-thread task time per frame, median of the three averages. rAF intervals, World, HUD, overview update and time to the frame after the share selection changed are p50 / p95 / p99 / max. World includes drawing the field. HUD includes map refreshes from snapshots. M update also counts direct changes by keyboard. Decode, GPU and draws per submit are p95. Uploads count texture image writes across the three samples. The original GPU histogram saturates at 1 ms, so those p95 cells give only a lower bound. The longest GPU query, measured without that cap, was 6.276 ms.

| Start | Seat | View | Main | rAF | World | HUD | M update | Arrow → frame | Decode | GPU | Draw | Uploads |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 40 | host | wide | 0.74 | 6.9/7/7.1/7.2 | 0.4/0.6/0.8/1.2 | 0.1/0.3/0.4/0.5 | — | — | 0.2 | 1 | 1 | 5 |
| 40 | guest | wide | 0.85 | 6.9/7/7.1/7.2 | 0.3/0.5/0.6/0.8 | 0.2/0.3/0.3/0.4 | — | — | 0.2 | 1 | 1 | 5 |
| 40 | host | M | 0.57 | 6.9/7/7.1/7.2 | 0.3/0.4/0.4/1 | 0.2/0.7/1/1.4 | 0.4/0.9/1.4/1.7 | 3.8/7/7/7.4 | 0.2 | 0.796 | 1 | 5 |
| 40 | guest | M | 0.74 | 6.9/7/7.1/7.2 | 0.2/0.3/0.4/0.7 | 0.2/0.7/1/1.6 | 0.4/0.9/1.5/1.8 | 3.8/7/7/7.4 | 0.2 | 0.941 | 1 | 5 |
| 40 | host | near | 0.61 | 6.9/7/7.1/7.1 | 0.3/0.5/0.8/1.7 | 0.2/0.3/0.3/0.5 | — | — | 0.2 | 1 | 1 | 5 |
| 40 | guest | near | 0.72 | 6.9/7/7.1/7.2 | 0.3/0.4/0.5/1 | 0.1/0.3/0.3/0.5 | — | — | 0.2 | 0.76 | 1 | 5 |
| 100 | host | wide | 0.82 | 6.9/7/7.1/7.2 | 0.4/0.7/1/1.4 | 0.2/0.3/0.4/0.5 | — | — | 0.2 | 1 | 1 | 7 |
| 100 | guest | wide | 0.93 | 6.9/7/7.1/7.2 | 0.4/0.6/0.7/1.5 | 0.2/0.3/0.4/0.7 | — | — | 0.3 | 0.033 | 1 | 7 |
| 100 | host | M | 0.66 | 6.9/7/7.1/7.2 | 0.3/0.4/0.6/1 | 0.2/0.9/1.2/1.3 | 0.5/1/1.4/1.6 | 4.4/7/7/7.2 | 0.3 | 0.031 | 1 | 7 |
| 100 | guest | M | 0.79 | 6.9/7/7.1/7.1 | 0.3/0.4/0.5/0.7 | 0.2/0.9/1.1/1.9 | 0.5/1/1.6/1.6 | 3.7/6.6/6.6/7.2 | 0.3 | 0.03 | 1 | 7 |
| 100 | host | near | 0.67 | 6.9/7/7.1/7.1 | 0.3/0.6/0.8/1.5 | 0.2/0.3/0.4/0.6 | — | — | 0.2 | 1 | 1 | 7 |
| 100 | guest | near | 0.79 | 6.9/7/7.1/7.2 | 0.3/0.5/0.5/0.8 | 0.2/0.3/0.4/0.4 | — | — | 0.2 | 0.166 | 1 | 7 |
| 250 | host | wide | 0.94 | 6.9/7/7.1/7.1 | 0.5/0.8/1.1/4.1 | 0.2/0.3/0.5/0.5 | — | — | 0.3 | 0.026 | 2 | 12 |
| 250 | guest | wide | 1.05 | 6.9/7/7.1/7.2 | 0.5/0.7/0.9/3.9 | 0.2/0.3/0.5/0.7 | — | — | 0.3 | 0.026 | 2 | 12 |
| 250 | host | M | 0.82 | 6.9/7/7.1/7.4 | 0.4/0.6/0.7/3.7 | 0.2/1.2/1.4/1.7 | 0.8/1.3/1.9/2.2 | 3.4/7.1/7.1/7.5 | 0.3 | 0.027 | 2 | 12 |
| 250 | guest | M | 0.96 | 6.9/7/7.1/7.3 | 0.4/0.5/0.7/4 | 0.2/1.2/1.4/1.6 | 0.8/1.3/1.9/2.1 | 3.2/7.2/7.2/7.6 | 0.3 | 0.027 | 2 | 12 |
| 250 | host | near | 0.81 | 6.9/7/7.1/7.2 | 0.5/0.7/1/4.5 | 0.2/0.4/0.4/0.5 | — | — | 0.3 | 0.042 | 1 | 12 |
| 250 | guest | near | 0.93 | 6.9/7/7.1/7.2 | 0.4/0.6/0.7/3.5 | 0.2/0.3/0.4/0.8 | — | — | 0.3 | 0.042 | 1 | 12 |
| growth | host | wide | 0.74 | 6.9/7/7.1/7.2 | 0.4/0.6/0.9/1.3 | 0.1/0.3/0.4/0.5 | — | — | 0.2 | 1 | 1 | 5 |
| growth | guest | wide | 0.85 | 6.9/7/7.1/7.2 | 0.3/0.5/0.6/0.9 | 0.2/0.2/0.3/0.4 | — | — | 0.2 | 0.038 | 1 | 5 |
| growth | host | M | 0.59 | 6.9/7/7.1/7.2 | 0.3/0.4/0.5/0.9 | 0.2/0.7/1/1.4 | 0.5/0.9/1.3/1.5 | 4.2/7.2/7.2/7.3 | 0.2 | 0.034 | 1 | 5 |
| growth | guest | M | 0.73 | 6.9/7/7.1/7.1 | 0.2/0.4/0.4/1 | 0.2/0.7/1/1.4 | 0.4/0.9/1.3/1.7 | 4.2/7.1/7.1/7.4 | 0.2 | 0.035 | 1 | 5 |
| growth | host | near | 0.59 | 6.9/7/7.1/7.1 | 0.3/0.5/0.7/1.4 | 0.2/0.3/0.4/0.5 | — | — | 0.2 | 1 | 1 | 5 |
| growth | guest | near | 0.71 | 6.9/7/7.1/7.2 | 0.3/0.4/0.5/0.7 | 0.1/0.2/0.3/0.5 | — | — | 0.2 | 0.159 | 1 | 5 |

Across 76,228 frame intervals, 0 exceeded 25 ms and 0 exceeded 50 ms. Both seats together registered all 288 changes. Peak net live WebGL textures 22, base level 6,647,614 pixels. The timer samples one WebGL submit in 15. Maximum disjoint count 0. The driver, compositing, DOM and framebuffer allocations are outside the texture count. Total GPU memory remains unknown.

## Why the first late-game turns took longer

Loading a fully developed battle immediately gives the engine no gradual warm-up against that combination of targets. In an isolated run the first paired turn in growth (tick 37,502) took 41.589 ms, including 39.102 in advance. An instrumented repetition visited 42,332 soldiers in 1,263 searches and saw 13 new navigation fields on that turn. Its 35.655 ms of maneuver included 6.986 walking. Creature target selection took 4.043 ms. The measurements include probe overhead and overlap. The slow step was real, the individual costs come from a separate run.

We tested two changes. **A** skips the air-unit lookup for bodies already beyond a creature’s search radius. **B** visits only the requested army in the spatial index. Blue slots enter each cell first, red slots second. Saving the first blue index per cell and stopping red traversal there preserves the original order, including distance ties. The extra array costs 3,472 bytes. In the same 12 seconds of growth the number of candidates passed to callbacks fell from 4,702,678 to 2,063,328, with the highest single-turn count falling from 42,332 to 13,560. The mixed-army path is still available. [Order test](../../../tests/spatial.test.ts)

Each comparison alternated two versions in three fresh Node processes per version. Values are median run p95 / p99, ms per turn including both seats when published. A repeat in each process gives the warm columns. These are short samples with run-to-run variation.

| Setting | Comparison | First pass, before | First pass, after | Warm, before | Warm, after |
| --- | --- | ---: | ---: | ---: | ---: |
| 300 growth | A alone | 9.773 / 12.820 | 9.336 / 13.168 | 6.851 / 8.208 | 7.004 / 8.647 |
| 300 growth | B alone | 9.722 / 12.564 | 9.287 / 12.607 | 6.861 / 8.391 | 6.375 / 7.655 |
| 300 growth | B → B + A | 9.337 / 12.291 | 8.959 / 12.220 | 6.428 / 7.983 | 6.086 / 7.146 |
| 250 fixed, legal | B → B + A | 8.960 / 13.022 | 8.596 / 12.898 | 6.152 / 7.397 | 6.232 / 8.097 |

A alone gave mixed results. B reduced repeated work. Together they improved both percentiles in the denser comparison. The fixed warm tail worsened modestly, and first-use spikes remained. We kept both pending a wider repeat. Separate [trace runs](../../../bench/pressure-notes.md) agreed on every comparison for the published state digest (growth 454705267, fixed legal −195309279). Timing excludes digest construction and the full diagnostic wrappers. Local run sets were late-roles, late-grid and late-dual.

## Wider repeat after both changes

`ce-reach` repeats all fourteen rows above. Same setup, ending counters and action count in each comparison with `ce-campaign`. Worker gives p50 / p95 / p99 / worst, including encodes. Encode and decode are p95. A miss means a run above 10/14 ms worker p95/p99 or 2/1.5 ms paired encode or guest decode p95. The total includes every turn. The publishing half is heavier.

| Scene | Before p95 | Worker | Δ p95 % | p95 per run | p99 per run | >16.67 ms | Encode | Decode | Peak B | Misses |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| legal/first | 8.711 | 2.826/8.346/12.641/41.564 | -4.2 | 8.215/8.346/8.888 | 12.304/12.641/12.656 | 2/3/3 | 1.487 | 0.908 | 32556 | 0 |
| legal/warm | 6.593 | 2.826/5.846/6.958/15.342 | -11.3 | 5.846/5.68/6.266 | 6.958/6.52/7.33 | 0/0/0 | 1.116 | 0.745 | 32556 | 0 |
| jobs/first | 8.987 | 3.247/8.422/12.014/46.133 | -6.3 | 8.473/8.422/8.398 | 12.423/11.85/12.014 | 2/3/3 | 1.492 | 0.896 | 33129 | 0 |
| jobs/warm | 6.354 | 3.015/5.648/6.844/17.029 | -11.1 | 5.648/5.761/5.613 | 6.731/7.081/6.844 | 0/1/0 | 1.109 | 0.742 | 33129 | 0 |
| 100/first | 7.985 | 2.749/7.843/12.491/38.892 | -1.8 | 7.786/8.305/7.843 | 11.12/12.591/12.491 | 2/2/3 | 1.275 | 0.834 | 27281 | 0 |
| 200/first | 6.021 | 3.056/5.707/6.973/14.604 | -5.2 | 5.534/6.155/5.707 | 6.739/7.259/6.973 | 0/0/0 | 1.087 | 0.736 | 32330 | 0 |
| 300/first | 6.325 | 3.021/6.188/7.16/11.673 | -2.2 | 6.188/6.096/6.261 | 6.917/7.382/7.16 | 0/0/0 | 1.174 | 0.731 | 35028 | 0 |
| max/first | 7.452 | 3.619/7.057/8.628/22.486 | -5.3 | 7.123/7.057/7.042 | 8.628/8.532/8.88 | 1/1/1 | 1.282 | 0.86 | 37991 | 0 |
| growth/first | 9.974 | 3.299/8.709/11.887/40.717 | -12.7 | 8.709/8.588/8.839 | 13.645/11.598/11.887 | 2/2/3 | 1.527 | 1.179 | 33003 | 0 |
| growth/warm | 6.769 | 2.955/6.068/7.254/16.378 | -10.4 | 6.068/6.034/6.261 | 7.254/7.035/7.624 | 0/0/0 | 1.094 | 1.003 | 33003 | 0 |
| growth-jobs/first | 6.497 | 3.316/6.36/7.541/18.769 | -2.1 | 6.36/6.404/6.149 | 7.541/7.751/7.409 | 1/1/1 | 1.131 | 1.048 | 33178 | 0 |
| growth-jobs/warm | 6.712 | 3.158/5.688/6.335/11.454 | -15.3 | 5.598/5.688/5.812 | 6.284/6.335/6.538 | 0/0/0 | 1.075 | 0.945 | 33178 | 0 |
| growth-max/first | 7.529 | 3.615/6.689/7.728/12.757 | -11.2 | 6.449/6.689/6.712 | 7.728/7.782/7.715 | 0/0/0 | 1.253 | 1.069 | 38308 | 0 |
| growth-max/warm | 7.242 | 3.626/6.618/7.718/13.018 | -8.6 | 6.489/6.764/6.618 | 7.718/8.118/7.404 | 0/0/0 | 1.237 | 1.073 | 38308 | 0 |

Full growth went from 9.974 to 8.709 ms at p95 and from 12.872 to 11.887 at p99. Keep both changes. All 42 samples met these four percentile targets. A fixed 250 setup can also reach 300 per side here. Its all-jobs first pass had the highest single step, 46.133 ms. Individual published turns can still exceed a frame budget even in a warm run. These checks do not support adding 400 or 1,000 to the lobby.

## A raid through a disconnect

This used [two production clients](../../../bench/link-voyage.mjs), one room at a time. No state edits. The red player moved south then west from camp, took Reed Ferry, walked back to the east pier and held there. Both players used Auto. The guest opened M, selected the pier and Ferry raid, compared walks to the same enemy muster yard and pressed Enter. We shaped the connection at 100 ms RTT and 8 Mbit/s, dropped the first dispatch at the application layer, duplicated the retry, then reloaded the guest during the four-second boarding countdown.

| Guest | Start | Measured ping ms¹ | HUD age p95 ms | Approval ms | Restore ms | Boarding s, before → after | Landed | Matched guest frames | Host pairs |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Chinese | 100 | 118.0 | 130.7 | 822 | 1,000 | 3.633 → 1.300 | 15 | 1,024 + 65 | 1,168 |
| English | growth | 125.6 | 130.4 | 812 | 1,149 | 3.633 → 1.067 | 6 | 1,025 + 59 | 1,170 |

¹ Only one ping in each short observation window. The longer matrix below samples many more. Approval measures Enter to a closed chart, including the lost send. Restore starts at RTC open and ends at the first displayed packet. Under this fault the retry used the same ID in each game. Exactly one squad disembarked for producer 0, serial 1. The commander stayed on the east bank. No second charge against manpower, no replayed confirmation, no shared-state or displayed HUD mismatch.

[Reviewing the six-person crossing](ce-crossing-en.png) · [Bad Chinese resume](ce-dock-before-zh.png) · [Fixed resume](ce-dock-zh.png)

The first runs showed a second opening announcement and a construction cue while the ferry was loading. Restoring an existing game now keeps the live status in view. The pier reads the live crossing even between context refreshes. The countdown follows the same order after reconnection and the action is available again after landing. The two-language test asserts both states. The English and Chinese review now make clear that the player stays ashore.

## Reading the map

[Before](ce-key-before.png) and [after](ce-key.png) show two captured moments at 1152×720, 90% scaling and no color. Previously both the yard and pier were diamonds. The two-post pier in the legend also appears on the map. Both banks are reachable from the keyboard. At an owned pier a guard order and the crossing shortcut remain separate choices.

The fixed-window review covered 560 views across both languages, five window sizes and 90, 100, 125 and 150% scaling. It exercised both extremes of game zoom, keyboard and pointer input, menus, combat and the chart. No measured clipping, undersized primary controls or below-threshold resolved contrast. The closest marker clearance was 36.9 CSS px. The probe resolved 15,169 contrast samples and left 20,711 unresolved. This does not establish contrast on every terrain or event background. The 10 local browser tests for the construction office and map also passed, including a changing flag, a possessed guard, a reused squad, a live crossing and urgent interrupts.

## Local transport and recovery

Two complete growth runs at v25, English host / Chinese host. Each used its own pair of browsers. Invitation first, then a typed lower-case code in the reversed run. The table gives p95 measured RTT, displayed packet age and guest Pin to HUD, all in milliseconds. Four Pin probes per phase. See [network method](../../../bench/link-notes.md) for the limits of these age and input proxies. Moderate is 50 ms at 8 Mbit/s. Target and recruiting are 100 at 8, reduced 100 at 4 and limited 200 at 2. Loss is 1% or 3% on the transport at 100 and 8. Drop independently omits one in five application snapshots (46 / 46 omitted). Recovery is the time to a fresh displayed sample after removing the rule. This sequence opens at 40 per side.

| Phase | RTT | HUD age | Key to HUD | Peak queued B | Frame skips | Recovery ms | Guest Mbit/s |
| --- | --- | --- | --- | --- | --- | --- | --- |
| direct | 0.4 / 0.4 | 33.3 / 33.2 | 38.1 / 19.6 | 0 / 0 | 0 / 0 | 18 / 41 | 1.71 / 1.71 |
| moderate | 69.3 / 71.3 | 89.1 / 87.1 | 97 / 115.5 | 7347 / 7285 | 0 / 0 | 19 / 15 | 1.72 / 1.73 |
| target | 125.4 / 124.7 | 133.3 / 128.6 | 202.1 / 171.6 | 14610 / 7311 | 38 / 36 | 24 / 36 | 1.47 / 1.49 |
| reduced | 131.1 / 136.2 | 135.2 / 136.2 | 172.8 / 178.4 | 8344 / 8410 | 40 / 40 | 20 / 32 | 1.55 / 1.53 |
| limited | 240 / 225.1 | 235.7 / 240.3 | 326 / 347.1 | 8592 / 8466 | 116 / 120 | 47 / 73 | 0.98 / 0.99 |
| loss1 | 279.5 / 484.1 | 356.3 / 584.4 | 315 / 581.7 | 25670 / 25636 | 145 / 155 | 12 / 64 | 0.73 / 0.69 |
| loss3 | 392.6 / 646.9 | 549.2 / 605 | 566.9 / 624 | 27435 / 27373 | 171 / 175 | 50 / 35 | 0.53 / 0.51 |
| drop | 0.5 / 0.6 | 59.7 / 58.8 | 48.6 / 64.9 | 0 / 0 | 0 / 0 | 32 / 32 | 1.76 / 1.75 |
| recruiting | 123.3 / 125.8 | 130.7 / 131.1 | 187.6 / 192.7 | 8944 / 9226 | 36 / 37 | 3 / 27 | 1.8 / 1.8 |

The worker published 4058 / 4058 frame pairs. 3187 / 3168 guest frames arrived, with zero unmatched payloads or shared-state mismatches. The HUD sampler recorded 0 / 0 differences between the newest packet and the UI at its first observation. Pin changes over two seconds, 0 / 0. A separate one-second transport blackout recovered in 261 / 236 ms. RTC open to display after mid-game reload was 913 / 1073 ms, after a terminal duel 799 / 655 ms.

Both runs checked the old version and occupied seat, command loss, duplication and reordering, a stale command after restart, held movement and guard in a frozen tab, both terminal frames, guest reload, rematch and expiry after 45.36 / 45.32 s. Each seat recorded a real freeze with zero animation frames. A lag indicator was visible at 200/2. Loss still damages control and response time over the reliable channel. These measurements do not include real household Wi-Fi, an internet route or a physical trackpad.

## Repeat on a local checkout

Use Node 22.23.3 and Chrome with the locked dependencies. Give each set a new label in place of `trial`. See [the pressure fixture](../../../bench/pressure-notes.md) for its four commands, file naming, diagnostics and summary. Run those separately from browser work. Run [three matches and fortification samples](ce-growth.md#paired-local-display) per label. The [performance reporter](../../../bench/ce-performance.mjs) also reads three runs of `node bench/browser-bench.mjs trial 40 100 250 growth`, using suffixes empty, `-2` and `-3`. Avoid labels starting with `baseline`, which select the archived game.

```powershell
foreach ($pass in 1,2,3) {
  $env:BENCH_VIEWS = "$pass"
  node bench/browser-bench.mjs "trial-chart-$pass" 40 100 250 growth
}
Remove-Item Env:BENCH_VIEWS
node bench/overview-report.mjs trial-chart 40 100 250 growth
node bench/viewport.mjs trial-view --gray --inputs --fixed-window --menus --map --growth --strict
node bench/link.mjs trial-dock 100 --sail
node bench/link.mjs trial-east growth --sail --swap
node bench/link.mjs trial-map growth
node bench/link.mjs trial-map-swap growth --swap
```
