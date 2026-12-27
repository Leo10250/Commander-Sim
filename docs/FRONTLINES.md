# Frontline combat, recruitment and siege

> **Archived v1 specification.** Priorities, controls and comparison arms below reflect their original milestone. [Current guide](../README.md) uses O for Auto, F to interact, B for construction and T for up to three squads. Barracks train over time. X1 and 60 stay off. See [next scope](CIVILIZATION-PLAN.md).

**Historical v1 precedence** · [51–74, integration order and design decisions](ARMIES.md) take precedence over earlier command, formation, roster, recovery and event rules.

[简体中文](FRONTLINES.zh-CN.md) · [Core design](PROGRESSION.md) · [Acceptance](PROGRESSION-TESTS.md) · [Implementation log](IMPLEMENTATION.md)

**Approved v1 extension · 27 December 2026.** This specification overrides conflicting older rules. The P0 build at `d5edcd4` is the finite control. The reference demo at `3161b4b` remains separate. Items 32–45 still apply, with continuous recruitment replacing the old lifetime pool, and the new T and 1 inputs replacing single-squad orders. Combat, capture, independent eras and defeating the camp keep their existing purpose. World events and all six branches stay in one match.

<a id="b46"></a>
## 46 · Skills on the action bar

Keep the six actions in one row with original pixel icons, short names and visible bindings. Hover, focus or a keyboard shortcut reveals a custom card without pausing. Show damage or effect, timing, reach, duration, cost, cooldown, resource or charge, direction, interrupts and exceptions where relevant. Derive these from the combat rules and the current fighter. Change immediately on weapon, armor, specialty, mastery, theft, possession and return. Differentiate ready, cooldown, insufficient stamina, charging, temporary effects, one use and unavailable with words or glyphs as well as color. A player using F and a trackpad must be able to inspect a disabled skill without activating it.

<a id="b47"></a>
## 47 · Continuous recruitment

Keep active soldiers, field capacity, stored reserves, storage capacity, recruitment rate, wave ceiling, time and arrival point distinct. The host accumulates fractional production. A barracks contributes a rate only while operational. Construction, demolition, conquest, repair and replacement never grant a lump sum. Pause at full storage without a backlog. A working training ground adds 20% field capacity. Losing it keeps living troops. Death is permanent. A replacement is a new person, trained gradually with the current working technology chain. Keep the shared major slot, native budget, crew and salvage limits. X1 stays off.

| Opening size | Stored / maximum | Base / trained cap | Wave ceiling with yard / without | Two barracks per minute |
| ---: | ---: | ---: | ---: | ---: |
| 40 | 20 / 20 | 40 / 48 | 6 / 4 | 3.2 |
| 100 | 50 / 50 | 100 / 120 | 15 / 10 | 8 |
| 250 | 125 / 125 | 250 / 300 | 38 / 25 | 20 |

Start with 2, 6, 8, 9, 10 and 11 total recruits per minute at 100 for zero through five barracks. Scale by starting size. The camp always contributes the minimum while alive. One barracks per eligible site. Show the actual change and when storage is full or exhausted. Keep 20 s waves, 18 s vacancy eligibility and a 30 s commander return. A fresh soldier marches from safe ground. Check contested forward destinations and home attackers. Delay unsafe arrivals without spending a recruit. No immediate front-line replacement.

**Physical plots.** Show the site, ordinary slots used, what becomes available in III and why choices close. Home has three, other towns one and then two. With X, review removal or a replacement on that site. Tap G at the original plot to demolish or at another to replace. X or Esc cancels. Confirm the loss, crew and actual gain before removing anything. Landmarks use separate space and lock only on starting work.

<a id="b48"></a>
## 48 · Fortifications and counterplay

One G order plans the defensible enclosure from actual site geometry, river, roads, neighboring posts and production plots. Vary it at camp, village and forward fort. Include a friendly gate, long linked walls, a protected interior and a viable flank. Preview gates, footprint, direction, protected area, roads affected, worker, time and blocked reasons. Use the same geometry to construct, collide, attack, repair and render. Stakes, timber, stone and civilization-specific works reflect the current era and actual operating state. A decoration grants no defense.

Enemy soldiers and dashes stop at solid defenses. Allies use friendly gates. Flyers clear ordinary walls. Direct ranged shots respect sight lines. Siege shells arc over cover. Rams prefer breaches in the making, infantry can force a gate slowly, and tank rushes stop against solid walls. Commanders attack structures with weapon-dependent strength and skills. Preserve ranged answers to flyers attacking the rear. Every section has its own health, opens a gap on collapse and can be rebuilt. Avoid trapping spawns or placing inaccessible works. Evaluate a 15–30 s detour for large works where the terrain permits it. Keep a quicker breach option. Share routes, invalidate on structural changes and vary AI responses to a weak gate, an opening, a flank or a threatened production site.

<a id="b49"></a>
## 49 · Up to three tactical squads

Hold T to aim and release to commit. Tap T to keep aiming, then tap again to confirm. Move the pointer or cycle objectives with arrows while WASD, F, mouse attack, block, dodge and skills remain available. Esc, blur, reconnect or lost visibility cancel aiming. Map clicks remain a shortcut. Show a numbered gold flag, target, mission, route, realistic headcount and composition, ETA when reliable, capture shortage and confirmation controls. The wheel changes size only while aiming. Offer a keyboard equivalent.

Use 10%, 15% by default, 30% or 50% of currently eligible soldiers, rounded to the nearest whole soldier. Exclude workers, recovery crews, protected or locked troops, major assets, other squads and dead soldiers. Choose appropriately for each mission. Prefer ground units at a capture, riders for a raid, shields and support on defense, rams and artillery at a gate. Assign capture, guard, attack, raid, siege or return based on the target. Hold the destination after success. Update targets visibly on loss, destruction or capture.

During T, 1–3 choose an independent slot. Allow retargeting, reinforcing and single recall. Display each flag, surviving strength, mission, travel, fighting, capture and garrison status on the map and in compact feedback. Clear eliminated groups. Outside aim, 1 follows with the main force and releases pinned support, 2 holds, 3 charges, 4 pins. Long 1 recalls all. Never submit both a G choice and a squad or field order on one input.

<a id="b50"></a>
## 50 · Integrated verification

Compare A finite, B production, C production plus fortifications, D all systems on matched maps and policies. Keep the earlier reference separate. Measure repeated late exchanges, casualties, production, empty reserves, field strength, sieges, comebacks, timeouts and responsiveness. Test expansion, rush, defense with counterattack, production raid, late siege and a 250-per-side siege with multiple squads and a shared event. Record bilingual screenshots, seat swaps and reconnects. Separate automation, local WebRTC, simulated delay and physical hardware evidence.

Aim for exploration during minutes 0–2, first battles at 2–4, specialization at 4–6, majors and events at 6–9, renewed assaults at 9–12 and decisive siege at 12–15. These are hypotheses. Preserve early victory, the 20-minute camp comparison and independent progress. No camp HP inflation, free revivals or Follow speed bonus. All material state, damage, production, eligibility and assignments are authoritative. Validate messages and rebuild from a bounded snapshot on rejoin.

Deferred work includes moats, advanced traps, freehand walls, individual selection, custom troop counts by class, formation editors, subordinate commanders, synchronized schedules and scripted tactics.
