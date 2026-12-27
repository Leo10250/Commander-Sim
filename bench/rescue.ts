// Run with node --import tsx bench/rescue.ts. Use --neutral for the
// eight-opening screen alone. Times in individual games are 60 Hz ticks.
// All steering and assignments use normal player inputs.
// The two fixture switches precede tick one. No position, health, guard,
// candidate, progress or reward is edited during play.
//
// The neutral comparison uses the same policy on both banks, including
// the option to abandon a slower raise. Follow-ups use one lower and one
// upper seed, with challenger roles reversed. Late waits 90 ticks before
// applying that policy. Contest races both armies to one wagon. Pressure
// trades the nearer wagon for the opponent's village and a barracks.
// Interrupt actively watches the first tell. Party sends 15 of 100 and
// recalls them one second after securing the site. Scripts test what is
// possible and how long it takes. They do not measure human preferences.
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Mob, type Rescue, type Site } from '../src/game/content'
import { legalPayload } from '../src/game/delivery'
import { SITE_RADIUS, aroundAllies, waypoint, worksOrder } from '../src/game/map'
import { Memory } from '../src/game/memory'
import {
  Button,
  CAMPS,
  RUN_SPEED,
  SIDES,
  TILT,
  dist2,
  facing,
  foe,
  neutral,
  type Side,
  type Vec,
} from '../src/game/model'
import { destination, reviewGoal } from '../src/game/squads'
import { cleanInput, packSeats, unpack } from '../src/game/wire'
import { validBasin } from '../src/game/validate'
import { wagonLayout } from './wagon-layout'

const seeds = [345, 351, 357, 369, 127, 132, 143, 163]
const probes = [351, 127]
type Trial = 'neutral' | 'late' | 'contest' | 'pressure' | 'party' | 'interrupt'
const seconds = (ticks: number) => Math.round((ticks * 100) / 60) / 100
const lens = (v: Vec) => ({ ox: 70 - v.x, oy: 70 - v.y * TILT, z: 1, width: 140, height: 140 })
const print = (x: unknown) => console.log(JSON.stringify(x))
const fresh = () => ({
  reach: [null, null] as (number | null)[],
  turn: null as number | null,
  watch: null as number | null,
  bash: 0,
  claimed: 0,
  squad: 0,
  returned: 0,
  guard: null as number | null,
  recall: null as number | null,
  home: null as number | null,
  village: null as number | null,
  producing: null as number | null,
})

function opening(seed: number, crossing: boolean, tell: boolean, trial: Trial, challenger: Side = 0) {
  const size = trial === 'party' ? 100 : 40
  const g = new Battle(size, 1, { seed, plans: [defaultPlan(), defaultPlan()] })
  const b = g.basin!
  wagonLayout(g, seed, crossing)
  if (!tell) b.wild['wagonGuard'] = () => false
  const ids = b.sites.flatMap((p, i) => (p.name === 'wagon' ? [i] : []))
  const pair = ids.map((i) => b.sites[i])
  assert.deepEqual(ids, seed % 6 === 3 ? [6, 7] : [8, 9])
  const guards = ids.map((i) => b.creatures.filter((m) => b.wild['state'].get(m)?.site === i))
  for (const group of guards) assert.equal(group.length, 2)
  const notes = SIDES.map(fresh)
  const parties = SIDES.map(() => ({ sent: new Set<number>(), returned: new Set<number>() }))
  const target = [...ids]
  const cleared: (number | null)[] = [null, null]
  const progress = [0, 0]
  const flags = new Map<Site, Rescue>()
  const rewards: (Rescue & {
    site: number
    actual: number
    commanderDown: boolean
    renownDelta: number
    reserveDelta: number
    aliveDelta: number
  })[] = []
  const prior = new Set<Mob>()
  let signals = 0,
    interrupted = 0,
    killedWinding = 0,
    disrupted = 0,
    conflict = 0,
    villageOrder = false
  if (trial === 'contest') target[challenger] = ids[foe(challenger)]
  if (trial === 'pressure') target[challenger] = foe(challenger)

  function observe() {
    const frames = packSeats(g).map((data) => unpack(data))
    for (const s of SIDES) {
      const frame = frames[s],
        v = frame.basin!
      assert(validBasin(v, size, frame.tick))
      assert.equal(v.teams[foe(s)].candidates, undefined)
      assert.deepEqual(
        v.teams[s].candidates,
        JSON.parse(JSON.stringify(b.teams[s].candidates ?? null)) ?? undefined,
      )
      for (const i of ids) assert.deepEqual(v.sites[i].rescue, frames[foe(s)].basin!.sites[i].rescue)
      // Public map names are not Chronicle encounters. Each fresh notebook
      // knows a wagon only after observation or owning either one.
      const memory = new Memory()
      memory.record(frame, s, lens(CAMPS[s]))
      assert.equal(
        memory.known.has('wagon'),
        pair.some((p) => p.owner === s),
      )
      memory.record(frame, s, lens(pair[0]))
      assert(memory.known.has('wagon'))
    }
  }
  function steer(s: Side) {
    const h = g.heroes[s],
      other = foe(s),
      cmd = neutral(),
      note = notes[s]
    const squad = b.teams[s].squads[0]
    if (trial === 'party') {
      // A missing party alone could mean it was wiped out. Count only
      // original soldiers who actually rejoined the commander alive.
      const party = parties[s]
      for (const u of b.units(s)) {
        if (!u.hp) continue
        if (u.group === 1) party.sent.add(u.serial)
        if (note.recall && !u.group && party.sent.has(u.serial) && dist2(u, h) < 95 ** 2)
          party.returned.add(u.serial)
      }
      note.squad = party.sent.size
      note.returned = party.returned.size
      if (!g.tick) {
        const p = pair[s]
        const goal = destination(b, s, h, b.units(other), p)
        cmd.dispatch = { x: p.x, y: p.y, slot: 1, share: 15, op: 'create', review: reviewGoal(b, goal) }
      } else if (squad) {
        if (squad.mission === 'guard') note.guard ??= g.tick
        if (note.guard && !note.recall && g.tick >= note.guard + 60) {
          cmd.dispatch = { x: h.x, y: h.y, slot: 1, op: 'recall', stamp: squad.ordered }
          note.recall = g.tick
        }
      } else if (note.recall) note.home ??= g.tick
      if (cmd.dispatch) assert(legalPayload(cmd, cleanInput(cmd), 1))
      g.input(s, cmd)
      return
    }
    if (trial === 'late' && s === challenger && g.tick < 90) {
      g.input(s, cmd)
      return
    }
    if ((trial === 'neutral' || trial === 'late') && !note.turn) {
      // Both players use the same rule. Start near home, but when behind
      // consider interrupting a visible enemy raise before its clock expires.
      const self = pair[s],
        theirs = pair[other]
      const eta = Math.max(0, Math.sqrt(dist2(h, theirs)) - SITE_RADIUS) / RUN_SPEED
      if (
        !theirs.spent &&
        theirs.raising === other &&
        theirs.progress > 0 &&
        (self.spent || theirs.progress > self.progress + 0.05) &&
        eta + 0.35 < 6 * (1 - theirs.progress)
      ) {
        note.turn = g.tick
        target[s] = ids[other]
      }
    }
    const p = b.sites[target[s]]
    if (trial === 'pressure' && s === challenger && p.owner === s) {
      note.village ??= g.tick
      if (!villageOrder && b.teams[s].available) {
        cmd.works = worksOrder(b, target[s], 'barracks')
        villageOrder = true
      }
      if (b.teams[s].supply.active > 0) note.producing ??= g.tick
    }
    const goal = aroundAllies(h, b.navigation.walk(h, waypoint(h, p, b.freeze), s), b, s)
    const walk = facing(h, goal)
    const nearby = b.creatures
      .filter((m) => m.hp && dist2(m, h) < 102 ** 2)
      .sort((x, y) => dist2(x, h) - dist2(y, h))
    const winding = (m: Mob) =>
      b.zones.some((z) => z.kind === 'slam' && z.owner === -1 && z.source === -2 - m.id)
    const mark = trial === 'interrupt' ? (nearby.find(winding) ?? nearby[0]) : nearby[0]
    const enemy = g.heroes[other]
    const combat = mark ?? (enemy.hp && dist2(h, enemy) < 96 ** 2 ? enemy : g.army.closest(other, h, 86))
    cmd.auto = true
    // Separate deliberate response from Auto. Give the guards one second
    // to telegraph an attack, then resume the same ordinary play.
    if (trial === 'interrupt' && mark && dist2(mark, p) < 190 ** 2 && !note.bash) {
      note.watch ??= g.tick
      if (g.tick - note.watch < 60) cmd.auto = false
    }
    cmd.aim = combat ? facing(h, combat) : walk
    if (mark && winding(mark) && dist2(h, mark) < 54 ** 2 && !h.bash && h.act === 'idle') {
      cmd.press |= Button.bash
      note.bash++
    }
    if (dist2(h, goal) > 18 ** 2) {
      const speed = trial === 'contest' || note.turn ? 1 : 0.78
      cmd.dx = Math.cos(walk) * speed
      cmd.dy = Math.sin(walk) * speed
    }
    g.input(s, cmd)
  }
  const before = () =>
    SIDES.map((s) => ({
      roles: new Map(
        b
          .units(s)
          .filter((u) => u.hp)
          .map((u) => [u.serial, u.kind]),
      ),
      commanderDown: !!g.heroes[s].back,
      renown: b.teams[s].renown,
      rescued: b.teams[s].rescues,
      reserve: g.army.reserves[s],
      alive: g.army.count(g.heroes[s]),
    }))
  observe()
  while (g.outcome === null && g.tick < 60 * (trial === 'party' ? 75 : 40)) {
    const old =
      g.tick % 6 === 5 && pair.some((p) => !p.spent && p.progress > 0.95) ? before() : undefined
    for (const s of SIDES) steer(s)
    g.advance(false)
    g.fx.length = 0
    for (const j of SIDES) {
      const p = pair[j],
        group = guards[j]
      for (const m of group) {
        const warning = !!m.hp && b.fight.locked(m)
        if (warning && !prior.has(m)) {
          signals++
          prior.add(m)
        }
        if (!warning && prior.delete(m)) {
          if (!m.hp) killedWinding++
          else if ((b.wild['state'].get(m)?.stun ?? 0) > 0) interrupted++
        }
      }
      if (group.every((m) => !m.hp)) cleared[j] ??= g.tick
      for (const s of SIDES) {
        const h = g.heroes[s]
        if (h.hp && dist2(h, p) < SITE_RADIUS ** 2) notes[s].reach[j] ??= g.tick
      }
      if (g.tick % 6 === 0 && !p.spent) {
        if (!p.guarded && p.contested) conflict++
        if (progress[j] > 0 && p.progress < progress[j]) disrupted++
        progress[j] = p.progress
      }
      if (!p.rescue) continue
      if (flags.has(p)) {
        assert.deepEqual(p.rescue, flags.get(p))
        continue
      }
      assert(old)
      const receipt = p.rescue,
        s = receipt.side,
        t = b.teams[s]
      assert.equal(p.owner, s)
      assert.equal(receipt.at, g.tick)
      assert(p.spent && t.household === 'wagon')
      assert.equal(new Set(receipt.riders).size, receipt.riders.length)
      const converted = receipt.riders.filter(
        (id) =>
          old[s].roles.has(id) &&
          old[s].roles.get(id) !== 'cavalry' &&
          b.units(s).some((u) => u.serial === id && u.kind === 'cavalry'),
      )
      assert.equal(converted.length, receipt.riders.length)
      assert.equal(t.rescues - old[s].rescued, converted.length)
      if (receipt.veteran !== undefined) assert(converted.includes(receipt.veteran))
      flags.set(p, structuredClone(receipt))
      notes[s].claimed++
      rewards.push({
        site: ids[j],
        ...receipt,
        actual: converted.length,
        commanderDown: old[s].commanderDown,
        renownDelta: t.renown - old[s].renown,
        reserveDelta: g.army.reserves[s] - old[s].reserve,
        aliveDelta: g.army.count(g.heroes[s]) - old[s].alive,
      })
      observe()
    }
    if (trial === 'party' && notes.every((n) => n.home)) break
    if ((trial === 'neutral' || trial === 'late' || trial === 'interrupt') && flags.size === 2) break
  }
  observe()
  const mirror = pair.every((p, i) => p.rescue?.side === i) && !conflict && !disrupted
  if (trial === 'party')
    for (const s of SIDES) {
      assert(notes[s].squad === 15 && notes[s].returned > 0)
      assert(notes[s].guard && notes[s].recall && notes[s].home)
      assert(notes[s].reach.every((t) => t === null))
      assert(pair[s].rescue?.side === s && !pair[s].rescue?.fought)
    }
  return {
    seed,
    size,
    crossing,
    tell,
    trial,
    challenger,
    ids,
    y: pair[0].y,
    ticks: g.tick,
    cleared,
    signals,
    interrupted,
    killedWinding,
    conflictSamples: conflict,
    lostProgressSamples: disrupted,
    mirror,
    notes,
    rewards,
  }
}

type Game = ReturnType<typeof opening>
function report(games: Game[]) {
  const by = (trial: Trial) => games.filter((g) => g.trial === trial)
  const total = (a: number[]) => a.reduce((n, k) => n + k, 0)
  const range = (a: (number | null)[]) => {
    const times = a.filter((x): x is number => x !== null)
    return times.length ? [seconds(Math.min(...times)), seconds(Math.max(...times))] : []
  }
  const late = by('late')
  const contested = by('contest').map((g) => ({
    attacker: g.challenger,
    claim: g.rewards.find((r) => r.site === g.ids[foe(g.challenger)]),
  }))
  const pressure = by('pressure').map((g) => g.notes[g.challenger])
  const parties = by('party').flatMap((g) => g.notes)
  const rewards = games.flatMap((g) => g.rewards)
  print({
    summary: 'follow-ups and totals',
    crossing: games[0].crossing,
    tell: games[0].tell,
    delayed: {
      games: late.length,
      redirected: late.filter((g) => g.notes.some((n) => n.turn)).length,
      disputed: late.filter((g) => g.conflictSamples).length,
      lostProgress: late.filter((g) => g.lostProgressSamples).length,
    },
    contest: {
      games: contested.length,
      awayWins: contested.filter((c) => c.claim?.side === c.attacker).length,
      unresolved: contested.filter((c) => !c.claim).length,
      claimSeconds: range(contested.map((c) => c.claim?.at ?? null)),
    },
    pressure: {
      games: pressure.length,
      working: pressure.filter((n) => n.producing).length,
      villageSeconds: range(pressure.map((n) => n.village)),
      productionSeconds: range(pressure.map((n) => n.producing)),
    },
    deliberateResponse: {
      signals: total(by('interrupt').map((g) => g.signals)),
      liveInterrupts: total(by('interrupt').map((g) => g.interrupted)),
      killedDuringWarning: total(by('interrupt').map((g) => g.killedWinding)),
    },
    remote: {
      squads: parties.length,
      sent: total(parties.map((n) => n.squad)),
      returned: total(parties.map((n) => n.returned)),
      guardSeconds: range(parties.map((n) => n.guard)),
      returnSeconds: range(parties.map((n) => n.home)),
    },
    rewards: {
      flags: rewards.length,
      actualRiders: total(rewards.map((r) => r.actual)),
      fought: rewards.filter((r) => r.fought).length,
      veterans: rewards.filter((r) => r.veteran).length,
      commanderDown: rewards.filter((r) => r.commanderDown).length,
      unexpectedRenownDelta: rewards.filter((r) => r.renownDelta !== (r.commanderDown ? 0 : 3)).length,
      bodyOrReserveChange: rewards.filter((r) => r.aliveDelta || r.reserveDelta).length,
    },
  })
}
function series(crossing: boolean, tell: boolean) {
  const games: Game[] = []
  const play = (seed: number, trial: Trial, challenger: Side = 0) => {
    const game = opening(seed, crossing, tell, trial, challenger)
    print(game)
    games.push(game)
  }
  for (const seed of seeds) play(seed, 'neutral')
  const mirrors = games.filter((g) => g.mirror).length
  const turns = games.filter((g) => g.notes.some((n) => n.turn)).length
  const contested = games.filter((g) => g.conflictSamples > 0).length
  const clear = games.flatMap((g) => g.cleared).filter((t): t is number => !!t)
  const lanes = [6, 8].map((id) => {
    const rows = games.filter((g) => g.ids[0] === id)
    const average = (ticks: (number | null)[]) => {
      const measured = ticks.filter((t): t is number => t !== null)
      return measured.length ? seconds(measured.reduce((a, b) => a + b, 0) / measured.length) : null
    }
    return {
      y: rows[0].y,
      reachSeconds: SIDES.map((s) => average(rows.map((g) => g.notes[s].reach[s]))),
      clearSeconds: SIDES.map((s) => average(rows.map((g) => g.cleared[s]))),
      claimSeconds: SIDES.map((s) =>
        average(rows.map((g) => g.rewards.find((r) => r.site === id + s)?.at ?? null)),
      ),
    }
  })
  print({
    summary: 'neutral',
    crossing,
    tell,
    games: games.length,
    mirrors,
    turns,
    contested,
    lanes,
    cleared: clear.length,
    meanClearSeconds: clear.length ? seconds(clear.reduce((a, b) => a + b, 0) / clear.length) : null,
  })
  if (!process.argv.includes('--neutral'))
    for (const seed of probes) {
      for (const s of SIDES) {
        play(seed, 'late', s)
        play(seed, 'contest', s)
        play(seed, 'pressure', s)
      }
      play(seed, 'interrupt')
      play(seed, 'party')
    }
  if (!process.argv.includes('--neutral')) report(games)
  return mirrors
}
for (const tell of [false, true]) {
  const mirrors = series(false, tell)
  if (mirrors >= seeds.length / 2) series(true, tell)
}
