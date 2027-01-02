# G recovery after 30 casualties

This is a [controlled synthetic stress test](../../../bench/growth-recovery.ts) for the [growth trial](ce-growth.md). It uses 192 measured minutes, seeds 127, 377, 63, 101, 811, 2027, 1 and 17, and both casualty sides. Each of three scenarios uses the same 16 seed and side combinations in each of four cells. The host replays 521 seconds of income and muster dates with one barracks and manually arranged bodies. Blocking both exits at 110 s costs one batch of five. It leaves 245 entrants versus 250 at the same absolute tick, with no prepared queue in either case. The last batch can start again nine seconds after the shock in the 245 cases. Both sides then advance 3,600 actual game ticks with Auto and no movement inputs. The results apply only to these staged battles. Natural matches and player behavior need separate evaluation.

All shocks kill the same original serials 1 through 30 at the same outpost. The defending commander holds that location. The attackers have 21 nearby soldiers and their commander on Charge. The defending village is the forward rally. The yard starts intact or disabled for 65 s. Groups guarding the rear stay outside the measured fight. The next external event is held outside the measured minute.

Line has 8 survivors and 5 living troops already on the road. Bare has no such help. Both have 20 reserve and 215 or 220 living globally after the shock. Dry uses synthetic prehistory losses of everyone beyond slot 29 from second 100. Its final setup bucket at second 521 removes six before the same 30 shock deaths. Dry then has no troops, no reserve, one second of fractional recruitment and older vacancies. The 19, 39, 59 second paid clock in dry differs from 20, 40, 60 in the stocked controls. Each 245/250 comparison holds the phase of that clock fixed.

## Production and arrival

All values are medians unless marked otherwise. Triples are +10 / +20 / +60 s, counted since the shock. First and paid are cumulative admissions. Net is the change in all living soldiers from immediately after the shock. Reached is cumulative distinct fresh lives inside 180 units of the original outpost. Damage counts fresh lives participating in a directly attributed cross-side damage event with both actors inside. Present counts current fresh occupants. Staged counts pre-existing bodies on the road reaching the same radius. Returned counts paid replacements of the 30 original lives reaching it.

| Group | n | First | Paid | Net | Reached | Present | Damage | Staged | Returned | Max reached by +20 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| line-245-up | 16 | 5 / 5 / 5 | 0 / 6 / 18 | 2 / 5 / 4.5 | 0 / 2 / 14 | 0 / 2 / 5 | 0 / 1 / 11 | 1 / 2 / 4 | 0 / 0 / 9 | 3 |
| line-245-down | 16 | 3 / 5 / 5 | 0 / 4 / 12 | 0 / 3 / -0.5 | 0 / 1 / 11.5 | 0 / 1 / 5 | 0 / 1 / 9 | 1 / 1.5 / 4 | 0 / 0 / 7 | 2 |
| line-250-up | 16 | 0 / 0 / 0 | 0 / 6 / 18 | -3 / -1 / 3 | 0 / 0 / 9 | 0 / 0 / 4 | 0 / 0 / 6.5 | 1 / 2 / 3.5 | 0 / 0 / 9 | 0 |
| line-250-down | 16 | 0 / 0 / 0 | 0 / 4 / 12 | -3 / -3 / -9 | 0 / 0 / 2 | 0 / 0 / 0 | 0 / 0 / 2 | 1 / 2 / 3.5 | 0 / 0 / 2 | 0 |
| bare-245-up | 16 | 5 / 5 / 5 | 0 / 6 / 18 | 5 / 10 / 7 | 0 / 0 / 3 | 0 / 0 / 0 | 0 / 0 / 3 | 0 / 0 / 0 | 0 / 0 / 3 | 0 |
| bare-245-down | 16 | 3 / 5 / 5 | 0 / 4 / 12 | 3 / 9 / 4 | 0 / 0 / 1 | 0 / 0 / 0 | 0 / 0 / 1 | 0 / 0 / 0 | 0 / 0 / 1 | 0 |
| bare-250-up | 16 | 0 / 0 / 0 | 0 / 6 / 18 | 0 / 6 / 7 | 0 / 0 / 1 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 1 | 0 |
| bare-250-down | 16 | 0 / 0 / 0 | 0 / 4 / 12 | 0 / 4 / 4 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 |
| dry-245-up | 16 | 5 / 5 / 5 | 0 / 0 / 2 | 5 / 4 / 1 | 0 / 0 / 3 | 0 / 0 / 0 | 0 / 0 / 3 | 0 / 0 / 0 | 0 / 0 / 0 | 1 |
| dry-245-down | 16 | 3 / 5 / 5 | 0 / 0 / 2 | 3 / 5 / 1 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 |
| dry-250-up | 16 | 0 / 0 / 0 | 0 / 0 / 2 | 0 / 0 / 1 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 |
| dry-250-down | 16 | 0 / 0 / 0 | 0 / 0 / 2 | 0 / 0 / 1 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | 0 |

## Pressure and exposure

Durations in seconds over the measured minute. Mobile counts unassigned soldiers and possession, excluding guards, crews and recovery. Waiting is commander down without a body. Thin is at most one friendly soldier in the measured radius. Past the post counts time after an enemy capture with a hostile soldier over 180 units beyond the post toward the defender. Siege is time after capture with hostile soldiers inside siege range. Counts of runs appear in the final columns.

| Group | Admit at | Zero | ≤1 | Mobile ≤1 | Waiting | Empty radius | Thin | Past the post | Siege | Captured | Siege reached | Camp hit | Retaken |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| line-245-up | 9 | 0 | 0 | 0 | 0 | 1.9 | 4.92 | 14.07 | 0 | 14 | 0 | 0 | 1 |
| line-245-down | 9 | 0 | 0 | 0 | 0 | 4.28 | 11.32 | 13.68 | 0 | 14 | 0 | 0 | 0 |
| line-250-up | 20 | 0 | 0 | 0 | 0 | 11.55 | 18.78 | 17.28 | 0 | 16 | 1 | 0 | 1 |
| line-250-down | 20 | 0 | 0 | 7.6 | 0 | 28.28 | 39.62 | 21.17 | 0 | 16 | 3 | 3 | 1 |
| bare-245-up | 9 | 0 | 0 | 9.27 | 0 | 50.55 | 60 | 45.9 | 0 | 16 | 2 | 2 | 0 |
| bare-245-down | 9 | 0 | 0 | 25.82 | 0 | 56.2 | 60 | 45.97 | 12.5 | 16 | 14 | 14 | 0 |
| bare-250-up | 20 | 0 | 0 | 29.75 | 0 | 58.4 | 60 | 45.97 | 23.32 | 16 | 16 | 16 | 0 |
| bare-250-down | 20 | 0 | 0 | 40.22 | 0 | 60 | 60 | 45.97 | 24.98 | 16 | 16 | 16 | 0 |
| dry-245-up | 9 | 25.45 | 42.13 | 42.13 | 9.37 | 53.2 | 55.55 | 45.92 | 0.4 | 16 | 16 | 0 | 0 |
| dry-245-down | 9 | 25.75 | 41.77 | 41.77 | 10.95 | 60 | 60 | 45.97 | 25.97 | 16 | 16 | 14 | 0 |
| dry-250-up | 39 | 45.6 | 60 | 60 | 23.13 | 60 | 60 | 45.97 | 13.1 | 16 | 16 | 8 | 0 |
| dry-250-down | 39 | 45.6 | 60 | 60 | 23.13 | 60 | 60 | 45.97 | 13.1 | 16 | 16 | 8 | 0 |

## Net rates and routes

Interval rates are median net soldiers per minute over 0–10, 10–20, 20–40, 40–60 seconds. Route counts are totals over each 16-run cell. Empty and disrupted are attempts. Forward and detour are soldier counts. The final four columns count cumulative distinct arrivals and contacts across runs.

| Group | Net rates | Attempts | Empty | Disrupted | Forward | Detour | Reached +20 | Damage +20 | Reached +60 | Damage +60 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| line-245-up | 12 / 15 / -3 / 7.5 | 48 | 0 | 25 | 66 | 38 | 32 | 17 | 226 | 174 |
| line-245-down | 0 / 18 / -9 / 1.5 | 48 | 0 | 23 | 50 | 21 | 18 | 12 | 183 | 148 |
| line-250-up | -18 / 12 / 3 / 9 | 48 | 0 | 23 | 75 | 27 | 0 | 0 | 124 | 101 |
| line-250-down | -18 / 0 / -9 / -1.5 | 48 | 0 | 28 | 40 | 28 | 0 | 0 | 46 | 39 |
| bare-245-up | 30 / 30 / -1.5 / -3 | 48 | 0 | 48 | 0 | 84 | 0 | 0 | 58 | 56 |
| bare-245-down | 18 / 36 / -15 / 0 | 48 | 0 | 48 | 0 | 39 | 0 | 0 | 14 | 11 |
| bare-250-up | 0 / 36 / 0 / 3 | 48 | 0 | 48 | 0 | 54 | 0 | 0 | 15 | 8 |
| bare-250-down | 0 / 24 / 0 / 0 | 48 | 0 | 47 | 0 | 36 | 0 | 0 | 6 | 2 |
| dry-245-up | 30 / -6 / -9 / 0 | 48 | 16 | 48 | 0 | 28 | 4 | 4 | 52 | 52 |
| dry-245-down | 18 / 12 / -12 / 0 | 48 | 16 | 48 | 0 | 16 | 0 | 0 | 0 | 0 |
| dry-250-up | 0 / 0 / 3 / 0 | 48 | 16 | 32 | 0 | 16 | 0 | 0 | 0 | 0 |
| dry-250-down | 0 / 0 / 3 / 0 | 48 | 16 | 32 | 0 | 16 | 0 | 0 | 0 | 0 |

## Paired change

Median within-pair differences, later minus earlier or yard down minus up. Positive seconds indicate more time in that state.

| Comparison | Net +10 / +20 / +60 | Reached +10 / +20 / +60 | Zero | ≤1 | Mobile ≤1 | Waiting | Thin | Past the post | Siege |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| line-245-down-up | -2 / -2 / -6.5 | 0 / -1 / -2.5 | 0 | 0 | 0 | 0 | 2.75 | 0 | 0 |
| line-up-250-245 | -5 / -5.5 / -3 | 0 / -2 / -7 | 0 | 0 | 0 | 0 | 13.37 | 1.85 | 0 |
| line-down-250-245 | -3 / -5.5 / -8 | 0 / -1 / -10 | 0 | 0 | 6.57 | 0 | 24.87 | 8.72 | 0 |
| line-250-down-up | 0 / -2 / -9 | 0 / 0 / -6 | 0 | 0 | 5.2 | 0 | 13.78 | 3 | 0 |
| bare-245-down-up | -2 / -1.5 / -3 | 0 / 0 / -3 | 0 | 0 | 14.8 | 0 | 0 | 0.05 | 11.85 |
| bare-up-250-245 | -5 / -4 / -1 | 0 / 0 / -2.5 | 0 | 0 | 19.37 | 0 | 0 | 0.05 | 23.28 |
| bare-down-250-245 | -3 / -5 / 0 | 0 / 0 / -0.5 | 0 | 0 | 13.75 | 0 | 0 | 0 | 9.33 |
| bare-250-down-up | 0 / -2 / -3 | 0 / 0 / 0 | 0 | 0 | 9.83 | 0 | 0 | 0 | 0.53 |
| dry-245-down-up | -2 / 1 / 0 | 0 / 0 / -3 | 0.62 | -0.07 | -0.07 | 1.77 | 4.45 | 0.07 | 25.55 |
| dry-up-250-245 | -5 / -4 / 0 | 0 / 0 / -3 | 20.67 | 17.87 | 17.87 | 13.75 | 4.45 | 0.07 | 12.7 |
| dry-down-250-245 | -3 / -5 / 0 | 0 / 0 / 0 | 19.5 | 18.23 | 18.23 | 12.12 | 0 | 0 | -0.05 |
| dry-250-down-up | 0 / 0 / 0 | 0 / 0 / 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Accounting

Across 192 trials the largest fresh count by +20 was 3. Threshold failures were 0. The ledger audit reconciled 5760 shock deaths, 480 first and 2048 paid admissions, 1920 of those replacing original shock deaths and 2087 further deaths. The earliest paid replacement in the measured intervals was 20 s old. The observer checked 1536 seat packets with a peak of 14096 bytes.

Per-life traces and raw ledgers stay local. Group and paired statistics in the generated summary include sample counts, median, nearest-rank p95 and range. First contact or arrival times are conditional on observation by +60. Absence is censored. The independent local reconciliation counted the same lives as the observer.

Reproduce the full panel in a fresh directory with `node --import tsx bench/growth-recovery.ts recov-rerun`. Alternatively, summarize the existing trial streams with `node --import tsx bench/growth-recovery.ts recov-summary --combine recov-d recov-e recov-f`. The combined summary recalculates all paired statistics from individual trials.
