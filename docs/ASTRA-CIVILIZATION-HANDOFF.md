# Astra 6.3 Persistent · Civilization & Expansion

**Future implementation only.** This is the only active implementation handoff. Its tagged plan contains everything needed for another session. Previous v1 handoff is archival. No publication authorization. Local checkout and tag are required for these unpublished files.

**Combat amendment.** Use `ce-plan-v2` including M0a and M2b. It supersedes the earlier prompt for `ce-plan-v1` at `552640d`. If work already started from v1, inspect the diff, preserve the existing implementation, integrate these planning changes and validate missing gates before advancing.

## Start or resume

Use the following checks before editing. These read-only commands work in PowerShell.

```powershell
Set-Location -LiteralPath 'C:\Users\Leo\Documents\GitHub\Commander-Sim'
git status --short --branch
git worktree list
git remote -v
git rev-parse main
git rev-parse "refs/tags/ce-plan-v2^{commit}"
git rev-parse refs/heads/feature/civilization-expansion
git log -3 --oneline ce-plan-v2
git diff --stat 19b96e7 ce-plan-v2
git branch --list feature/civilization-expansion-playable
```

The local fixed planning tag resolves to this documentation commit. Compare its full SHA to the handoff supplied by the user. The branch may move later, so prefer the verified immutable SHA. The only change outside documentation since stable main is the held-key regression test at a8def66. Preserve historical refs even if remote branches move. On first use, with no conflicting edits, run `git switch -c feature/civilization-expansion-playable ce-plan-v2`. Otherwise check ancestry with `git merge-base --is-ancestor ce-plan-v2 HEAD` on the existing implementation line and verify its log before resuming. Use a separate nonconflicting local worktree if necessary. No automatic reset, stash, blanket clean, tag changes, public room, release build upload or checkout of an outdated reference. If planning objects are unavailable, recover them from this local repository before proceeding. They are not on origin.

## Execution

[Scope and milestone exits](CIVILIZATION-PLAN.md) · [Verification matrix](CIVILIZATION-TESTS.md) · [Persistent log](CIVILIZATION-IMPLEMENTATION.md). Log evidence at the time it is collected. Make isolated reversible commits on the implementation line, stage explicit paths, record SHAs and next command. Validate the integration of accepted changes after each trial. Failed gates lead to diagnosis, a fix and replay, or a documented fallback followed by the next applicable milestone. A deferred trial receives a recorded reason. No speculative prerequisite, fabricated human test or expanding scope through historical notes.

At closure update actual EN and zh-CN rules, navigation, controls, UI states, multiplayer, installation, architecture, test evidence, known gaps and backlog statuses. Consolidate your duplicate working drafts, archive superseded instructions, retain historical data and useful decisions, check links and source parity and remove only your own unneeded temporary artifacts. Inspect staged diff and worktrees. No local labels implying deployment. Include exact commands, ports, room setup and physical device limitations. Record every review finding with outcome and independent reproduction after fixes.

## Prompt for a clean chat

```text
You are Astra 6.3 Persistent. Implement Commander Sim’s Civilization & Expansion update autonomously through M0–M5. Begin by reading and executing docs/ASTRA-CIVILIZATION-HANDOFF.md in C:\Users\Leo\Documents\GitHub\Commander-Sim (https://github.com/Leo10250/Commander-Sim). All instructions and decisions are in this repository.

Stable main is 19b96e787a56ac9eacd0295686e10ab0e36b9a72. Published gameplay 5a9a71f8d0d23e437d91afca827db62996143cc5 is tree-identical. Test-only parent a8def667988ecdf2ea673e87ae1690a9fba1edf6. Planning branch feature/civilization-expansion, local tag ce-plan-v2, commit given by git rev-parse "refs/tags/ce-plan-v2^{commit}" in this checkout. Verify refs, status, ancestry and diff. Preserve all existing local work, research, untracked files, main, tag, planning and live demo. Start feature/civilization-expansion-playable from the exact planning commit. If already started, verify ancestry and resume from the implementation log. Never overwrite another branch. Keep checkpoints local. No push, merge, hosting changes, purchases or deployment without fresh authorization.

Read docs/CIVILIZATION-PLAN.md first for scope and precedence, then CIVILIZATION.md, CIVILIZATION-UI.md with both SVGs, CIVILIZATION-REFERENCES.md, CIVILIZATION-TECH.md, CIVILIZATION-TESTS.md, CIVILIZATION-IMPLEMENTATION.md in docs/, then root BACKLOG, MULTIPLAYER, DESIGN, README, docs/RESULTS and relevant Simplified Chinese counterparts. Current source controls baseline facts. Archived proposals cannot add scope.

Use CE-01–26 (#75–100) and TECH-01–13 dispositions. M0 reproduce baseline and instrument. M0a fix role-specific ground takeover, controlled arrows, siege, healing, effects and rank feedback on both seats before city work. M1 unify B/F, prove safe repair-all before automatic repairs and opt-in upgrades. M2 deliver visible homecoming, rescued families, terrain sectors, real civilian work state and simple defense. M2b test earned commander techniques at fixed army size and compare rank timing separately. Meet P1/P2 and P/U/N, including organic rank gains, Auto play and crowded combat. M3 trial 40→80→150→250 finite first entries separate from paid casualties. M4 integrate live map, contextual missions, real ferry routes, raids, world threats and conditional comparisons. M5 balance, profile, independently review, fix and finish. Evaluate each evidence gate. Keep working defaults if a trial fails. No compulsory wallet, extra land, ram or longer clock without evidence. No X1, extra major, linear conquest, secret fog, real convoys, expanded map, engine rewrite or new modes.

Protect responsive combat, equal-size humans, 30 s takeover, finite reinforcements, distinct eras, existing paths, camp victory, AI and private two-browser room codes. Preserve fixed sizes, EN and Simplified Chinese, keyboard and trackpad Auto. Study the game references and original layouts. Keep central combat clear and choices understandable. Retain TypeScript, PixiJS, host worker, validated versioned WebRTC and local decoration. Target 60 Hz, worker p95 ≤10 ms, local Pin-to-frame p95 ≤80 ms, frames under 60 KiB and all documented gates.

Validate every milestone before continuing. Run npm run build, npm test, npm run test:e2e, npm run bench, npm run bench -- --stress and the exact fortifications, two-Chrome and pacing commands in CIVILIZATION-TESTS.md. Actually play AI and two-client matches, swap seats, languages and styles. Inspect screenshots and test congestion, resume, rematch, life accounting and repeated late engagements. Separate local tests from real WAN, Mac and human evidence.

Commit recoverable milestones and maintain docs/CIVILIZATION-IMPLEMENTATION.md throughout. Continue beyond scaffolding or the first feature. Require independent integrated code review, a separate actual gameplay reviewer and a fresh blind UI reviewer given only the running game and goals, followed by an informed bilingual pass. Fix significant findings and independently retest, including a fresh blind follow-up. Reconcile bilingual rules, controls, backlog and evidence, check links, remove only your own temporary artifacts. Report every ID, actual before/after performance, review outcomes, unresolved risks, commits and concrete local two-player instructions.
```
