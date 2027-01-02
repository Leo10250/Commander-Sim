# P1 soldier takeover and release probe

Use Node 22.23.3, installed dependencies and Chrome. From the repository root,
choose a fresh lowercase label for every command. Set `BODY_PORT` to change
the first of the two loopback ports, which default to 4392 and 4393.

```sh
node bench/body.mjs baseline-scenes bow archer catapult medic rifle melee rider volley tank slam ram crowd
node bench/body.mjs baseline-extra2 bow natural remaining
node bench/body.mjs baseline-pressure crowd wall moon skipped rejoin catapult
node bench/body.mjs after-combat all
```

Two independent headless Chrome clients use the real lobby, WebRTC,
keyboard and pointer. The guest is muted and requests reduced motion.
The probe swaps English and Chinese between seats across scenes and drives
opposite zoom limits. `natural` uses the normal 100-per-side start and real
combat. Other scenes use seed 377 and initial placement in the local
test worker. A neutral warning defeats two wounded commanders. Each has a
nearer scout ineligible for transfer. The simulation chooses the ground
slot. The staged tests make no later writes to the simulation.

## Before M0a

On the unchanged game tree at `952fa11`, the first natural march ended
with the attacker knocked clear and regenerating. Pursuing the defender
with movement keys yielded a natural death at tick 736. Blue took a
42 HP Hunter, pressed J at 744, struck at 750, guarded at 771 and returned at 2536.
The two fixture batches reached all 51 ground kinds and excluded seven
air kinds. Across 56 occupied seats they produced 64 generic light
attacks including repeats. These are local automated observations.

| Scene | Observed behavior |
| --- | --- |
| Bow at 40 per side | A light arc and immediate 25 damage each. In the worker trace blue started at 43, hit at 48 and was idle at 72. |
| Archer and mounted bow | The clients saw 17 and 18 damage on the same frame as the light arcs. A second exchange at 1836 put blue in another body. Both returned at 1872, 1800 ticks after transfer. |
| Catapult and artillery | The first volley dealt 24 and 27 immediately and drew 0.2 s arrows with the same sword sweeps. Both became idle at 141. Slot reload stayed frozen at 0.58 s from transfer to handoff. AI regained 10 and 35 HP with merit 5 and created 1.37 s, radius 55 shells at 1908, just 72 ticks after the last controlled release. |
| Medic and healer | Both showed melee actions and damaged enemies for 16 and 18 despite wounded allies. The healer used Auto. |
| Outrider and rifle | Both showed arcs. Only the longer-range rifle generated an arrow. |
| Crowd at 250 per side | Twenty clicks and twenty accepted lights per seat in live melee with 24 persistent zero-power ambient arrows. Neither client saw a new controlled arrow. |
| Village gate | The archer hit the gate for eight. The catapult behind it hit the archer for 24 at 126 and was idle again at 141. Both players saw arcs. |
| Blood Moon | Laser and archer did 23 and 17 at tick 127 and drew the same arcs across the dark red field. |
| Six skipped snapshots | Excluding guest ticks 122 through 132 hid both attack cues. Guest HP caught up at 134 with a single arrow frame remaining. |
| Rejoin | Both sides opened a second channel. Artillery and catapult resumed at 59 and 37 HP with one light attack each. |

## Checking later builds

`all` includes the primary scenes, remaining ground pairs, a village circuit,
Blood Moon, skipped guest snapshots, actual data-channel reconnection and the five late-game cases.
Use a single scene name for a rerun. Compare the two localized JSON traces
and PNGs in `.local/ce/body-LABEL/SCENE`. The first batch captured accepted
frames at roughly two-tick intervals. Later batches also record every
worker step in `ticks.json`. Compare command, release, damage, readiness,
handoff and first AI action. Check each actual render against the recorded
geometry and outcome. A logged paint alone cannot establish readability.
The local fault injection omits snapshots above SCTP. It measures neither
WAN loss nor field latency. Sound records are synthesis calls.

For blind review, give a fresh reviewer only the shuffled `crowd/blind`
field images. The yellow marker indicates the controlled shooter. Record
direction and hit, block or miss for ten images before opening the adjacent
`key.json`. Require at least nine directions and eight outcomes correct.
Old generic effects lack an authoritative outcome key. Score outcomes on
the new release feed. Report automated checks separately from first-time
human play and performance measurements.

## Retest at full strength

`node bench/body.mjs LABEL natural grown` runs the unmodified opening and
seven separate growth games. `node bench/body-report.mjs LABEL` checks the
resulting traces. Use a fresh label each time. For the seven games,
[late-field.ts](late-field.ts) places the economic buildings and sets era
and personal progression. It runs the real initial and reserve admission
clocks with the exits clear. At 613 seconds each player has 250 first
arrivals and 50 paid admissions. Both commanders are rank IV with full
horns, except the guest in `grown-parry`. These are staged combat
checks. Use a separate ordinary game for pacing and rank timing.

- `grown-bow` sends both armies into the fight, fills the ordinary effect
  pools and uses both horns. Check the first arrow for Rally, then check
  that the remaining nineteen arrows on each seat do not spend it again.
- `grown-archer`, `grown-shell`, `grown-heal` and `grown-front` use
  the same neutral hazard as their smaller counterparts. Most soldiers
  begin south of the two test bodies, stunned for the first 3.2 seconds.
  Two cases continue through the 30-second transfer and release of the
  next AI turn. Trace ticks are absolute throughout.
- `grown-parry` and `grown-combo` put the archer and spear commander
  opposite one another. The host selects Thrust using the keyboard. The
  guest uses Auto, guards, then closes in on a file of three cavalry.
  Both lines have a four-second stun to hold this arrangement. At
  3 Renown a parry should unlock a real Riposte, before the first horn.
  At rank IV, spending the horn before releasing guard should apply
  Riposte and Rally to the same swing, with different victims.

## Paired headless comparison

Run `node --import tsx bench/possession.ts` once for each ruleset and redirect its JSON lines to a fresh local file. Supply optional kind names for a subset. Each kind uses two sides at fixed 40, seed 377, against a stationary commander. A ram gets a hostile gate and a healer gets a wounded ally. The setup ends after a lethal blow. Each nominal six-second case uses repeated J taps or Auto. A separate half-second steering case measures displacement. This isolates readiness and targeting. It is not an estimate of player skill or typical DPS.

`node bench/possession-report.mjs candidate.jsonl control.jsonl --same` asserts unchanged HP transitions, merit, residual reload and travel on the firing cases when isolating a cue change. Use without `--same` to compare deliberate mechanics changes. First and gap values use simulation ticks. A J attempt arrives every 15 ticks, so manual cadence includes that sampling granularity. Compare the actual render with the browser cases above.
