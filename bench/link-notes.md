# Local WebRTC checks

Run with Node 22, project dependencies and desktop Chrome. Reserve loopback ports 4380–4381 or set `LINK_PORT` for a different pair. Use a new label each time. The harness builds a private client, starts its own PeerJS broker and launches two Chrome processes. It writes JSON traces, a summary and screenshots under `.local/ce/link-<label>/`. A failed check sets a nonzero exit code. No public signaling, external STUN or game server is required.

```sh
node bench/link.mjs after 250
node bench/link.mjs after-reverse 250 --swap
node bench/link.mjs check 250 --quick
node bench/link.mjs crossing 100 --sail
node bench/link.mjs reverse-crossing growth --sail --swap
node bench/link.mjs rematches 0 --memory
```

Default uses EN host, zh-CN guest and invite link. `--swap` reverses languages and types the code. `--quick` skips admission denials, some link conditions, terminal play and the 45 s timeout. `--memory` omits the traffic recorder and samples the two page heaps after forced GC at the end of a warm-up duel and three rematches.

The full probe shapes the guest's network in Chrome before the first RTC connection. RTT varies by up to ±6 ms. Measured game ping includes queuing. A 100% loss pulse must interrupt the established channel. Separate application faults drop every fifth nonfinal snapshot, duplicate a Pin, delay Hold past Charge, omit a Pin and replay a command after reset. Since protocol 18 the probe has checked command identity, gap feedback, retry and receipts. Browser suspension requires real freeze/resume events and zero animation frames during the freeze.

The separate `--sail` scenario uses Auto on both clients. The guest marches from camp to the ferry, captures it, assembles at the east pier and reviews the producer in M. With 100 ms / 8 Mbit/s shaping, drop the first dispatch, duplicate a retry and reload the guest during the four-second boarding interval. Check for a single order, decreasing time on the same boat, the reviewed producer and serial after landing, and the commander still on the near bank. Use 40, 100 or growth. The additional connection attempts still check rejection of an old protocol and an occupied seat.

## Protocol 17 control

Windows 11 Pro 26300, Ryzen 7 7800X3D, headless Chrome 159.0.8154.113, 1280×800, ~144 Hz, source at `952fa11`, 2026-12-27 10:56–11:03 UTC. Labels were `before 250`, `before-queue 250 --quick --swap` and `before-memory 0 --memory`. All three built the same client. The network runs used seed 127, Charge and Auto on both seats. Each full cell sampled ~7.6 s of one ongoing battle. Age measures host page receipt of the worker's packet to guest animation frames sampling its latest packet. Throughput counts received snapshot payloads only.

| Configured RTT / Mbit/s / loss | Ping p50 ms | Age p95 ms | Mbit/s | Skips |
| --- | ---: | ---: | ---: | ---: |
| Direct | 0.5 | 32.7 | 2.98 | 0 |
| 50 / 8 | 66.0 | 91.6 | 3.04 | 0 |
| 100 / 8 | 112.4 | 115.8 | 3.05 | 0 |
| 100 / 4 | 126.5 | 125.4 | 3.06 | 0 |
| 200 / 2 | 1597.0 | 2641.6 | 1.90 | 16 |
| 100 / 8 / 1% | 205.5 | 650.1 | 1.27 | 140 |
| 100 / 8 / 3% | 435.4 | 1018.4 | 0.55 | 191 |
| Direct, 46 application drops | 0.4 | 59.9 | 2.81 | 0 |

- Both network runs failed command safety. Duplicate Pin toggled twice, delayed Hold replaced Charge and a prior round Pin affected a new game. The shorter run also confirmed a missing Pin never recovered.
- At 200/2 one Pin appeared after 2,845 ms. The original 2 s matching window marked it missed. The recorder now counts late transitions separately. Discard the first run's queue gauge, which followed a rejected connection. With that fixed, the shorter reversed run saw 38,151 B peak, 8/127 snapshots skipped and a fresh HUD within 130 ms of clearing 200/2.
- Full run had zero shared-state mismatches in 3,018 worker pairs and zero unmatched guest packets. One HUD sample per side disagreed during transitions. A 1 s loss pulse stopped traffic and recovered in 244 ms. Guest reloads restored the same live round in 1,124 ms and terminal draw in 862 ms from channel open. Rematch reset both commanders, guest grace expired in 45.4 s and both frozen tabs released guard and movement.
- Three post-warm rematches retained 5.84–5.93 MB host and 5.84–5.92 MB guest JS heaps. Nodes stayed at 876/856 and listeners at 91/89. This excludes worker/GPU memory and longer soaks.

These are single-machine development samples. Repeat on the integrated build. Physical display latency, WAN, mobile and Mac are unmeasured here.
