import { affected } from '../src/game/skirmish'
import { Battle } from '../src/game/battle'
import {
  FAMILIES,
  FINALS,
  LANDMARKS,
  PATHS,
  TYPES,
  defaultPlan,
  family,
  majorFor,
  type Path,
  type EventName,
  type Structure,
} from '../src/game/content'
import {
  CAMPS,
  Button,
  MID,
  SIDES,
  dist2,
  facing,
  neutral,
  sign,
  type Army,
  type Side,
} from '../src/game/model'
import { doctrine } from '../src/game/doctrine'
import { economicPoint, producer, opposite } from '../src/game/map'
import { layout } from '../src/game/rampart'

// A paired intervention trial. Keep the enemy out of attack range at
// each bank and exclude runs with camp or PvP contact. Compare the same
// seed/route, rosters and duration in both seats. Only initial conditions
// and the planned event are staged. All movement/skills use normal input.
function defend(
  size: Army,
  path: Path,
  seed: number,
  name: EventName,
  phase: number,
  policy: number,
  route: number,
) {
  const game = new Battle(size, 1, { plans: [defaultPlan(), defaultPlan()], seed }),
    b = game.basin!
  const primary = family(path),
    start = [80, 280, 680][phase],
    lead = 12
  game.tick = start * 60
  b.stage = phase === 0 ? 1 : phase + 1
  b.creatures = []
  const data = SIDES.map((s) => {
    const prepared = !!(policy & 1),
      answer = !!(policy & 2) || policy >= 4
    const t = b.teams[s],
      h = game.heroes[s],
      camp = CAMPS[s],
      v = b.sites[s]
    Object.assign(t, {
      primary: phase ? primary : null,
      path: phase === 2 ? path : null,
      era: phase + 1,
      points: [100, 162, 228][phase],
      native: phase === 2,
      phase,
    })
    v.owner = s
    b.land.add(s, s, 'barracks', economicPoint(v, 0, false, s), true)
    if (phase) b.land.add(s, -1, LANDMARKS[FAMILIES.indexOf(primary)], { x: opposite(113, s), y: 602 }, true)
    if (phase === 2) b.land.add(s, -1, FINALS[PATHS.indexOf(path)], { x: opposite(210, s), y: 602 }, true)
    if (prepared) {
      b.land.add(s, -1, 'gate', layout(-1, s)!.edges[0], true)
      b.land.add(s, -1, 'tower', economicPoint(camp, 2, true, s), true)
      if (phase) b.land.add(s, s, 'gate', layout(s, s)!.edges[0], true)
    }
    Object.assign(h, { x: opposite(1170, s), y: 1060 })
    const line = b.units(s).slice(0, size)
    if (phase === 2) b.train(line.shift()!, majorFor(path))
    let idx = 0
    for (const [kind, n] of doctrine(t, phase, line.length, false))
      for (let j = 0; j < n; j++) b.train(line[idx++], kind)
    const rows = Math.ceil(Math.sqrt(1.7 * size))
    for (const [j, u] of b.units(s).slice(0, size).entries()) {
      u.x = h.x + sign(s) * (100 - 22 * Math.floor(j / rows))
      u.y = h.y + ((j % rows) - (rows - 1) / 2) * 18
    }
    game.input(s, { ...neutral(), order: 'hold' })
    return {
      s,
      prepared,
      answer,
      dead: 0,
      down: 0,
      bitten: 0,
      trained: 0,
      lostSupply: 0,
      worst: 0,
      threats: new Set<Structure>(),
      lost: new Set<Structure>(),
      hit: 0,
      damage: 0,
      commander: 0,
      response: -1,
      first: -1,
      diverted: 0,
      casualtyAt: -1,
      commandLoss: 0,
      majorLoss: 0,
    }
  })
  let sec = 0,
    pvp = 0,
    alive = 0,
    end = Infinity
  const loss = b.lost.bind(b),
    hurt = b.fight.hurt.bind(b.fight),
    damage = b.wild.damage.bind(b.wild)
  b.lost = (u) => {
    const d = data[u.side]
    d.dead++
    if (TYPES[u.kind].major) d.majorLoss++
    if (d.casualtyAt < 0) d.casualtyAt = sec
    loss(u)
  }
  b.fight.hurt = (u, p, from, player) => {
    const hp = u.hp,
      k = hurt(u, p, from, player)
    if (
      ('side' in from && from.side !== u.side) ||
      ('owner' in from && from.owner !== -1 && from.owner !== u.side)
    )
      pvp++
    data[u.side].damage += hp - u.hp
    return k
  }
  b.wild.damage = (m, p, s, interrupt, hero, soldier) => {
    const d = data[s],
      hp = m.hp,
      r = damage(m, p, s, interrupt, hero, soldier)
    if (hp > m.hp) {
      d.hit += hp - m.hp
      if (hero) {
        d.commander += hp - m.hp
        if (d.response < 0) d.response = sec
      }
      if (d.first < 0) d.first = sec
    }
    return r
  }
  b.wild.schedule(name, lead, route)
  for (let tick = 0; tick < 60 * (lead + 90) && tick < end && !game.outcome; tick++) {
    sec = +(tick / 60 - lead).toFixed(2)
    if (!(tick % 6))
      for (const s of SIDES) {
        const d = data[s],
          h = game.heroes[s]
        if (!d.answer || !b.event) continue
        const v = b.sites[s],
          target = b.creatures
            .filter((m) => m.hp && (m.x - MID.x) * sign(s) < 20)
            .sort((a, c) => dist2(a, h) - dist2(c, h))[0]
        const avoid = b.zones.find(
          (z) =>
            z.owner === -1 &&
            (policy >= 4 ? affected(z, h, 24) : dist2(h, { x: z.tx, y: z.ty }) < (z.radius + 30) ** 2),
        )
        const marker = b.event?.points[s]
        const intercept =
          name === 'eruption' && marker
            ? { x: marker.x + sign(s) * 76, y: marker.y + 421 }
            : policy >= 4 && marker
              ? { x: marker.x + sign(s) * 73, y: marker.y + (route ? -174 : 174) }
              : { x: v.x, y: v.y + (route ? 196 : -192) }
        const pos = avoid ? { x: h.x - sign(s) * 88, y: h.y + (h.y < 900 ? 93 : -93) } : (target ?? intercept)
        const next = policy >= 4 ? b.navigation.walk(h, pos, s) : pos
        const angle = facing(h, next),
          dist = Math.sqrt(dist2(h, pos))
        const go = dist > (target ? 36 : 12) && (pos.x - MID.x) * sign(s) < (name === 'boss' ? 0 : -250)
        const c = neutral()
        if (tick === 0) c.order = 'follow'
        c.aim = target ? facing(h, target) : angle
        if (go) {
          c.dx = Math.cos(angle)
          c.dy = Math.sin(angle)
        }
        c.auto = true
        if (avoid && !h.dash) c.press = Button.dash
        else if (target && dist < 72 && !h.bash) c.press = Button.bash
        else if (target && dist < 130 && !h.rush) c.press = Button.rush
        game.input(s, c)
        if (dist2(h, { x: opposite(1170, s), y: 1060 }) > 190 ** 2) d.diverted++
      }
    game.advance(false)
    game.fx.length = 0
    if (b.creatures.some((m) => m.hp)) alive = sec
    if (b.bites.length)
      for (const d of data) d.bitten = Math.max(d.bitten, b.bites.filter((q) => q.side === d.s).length)
    if (!b.event && !Number.isFinite(end)) {
      // Preserve direct exposure, then observe lingering disablement and
      // fire for eight seconds without entering the next warning.
      end = tick + 480
      for (const d of data) d.trained = b.teams[d.s].supply.produced
    }
    if (tick % 6 === 5) {
      for (const h of game.heroes) if (h.back > 0) data[h.side].commandLoss = 1
      for (const p of b.buildings) {
        const d = data[p.owner]
        if (p.hp < p.max || p.down > 0 || b.creatures.some((m) => m.hp && dist2(m, p) < 161 ** 2))
          d.threats.add(p)
        if (!p.hp) d.lost.add(p)
        if (producer(p.kind)) {
          if (!p.hp || p.down > 0) {
            d.down++
            if (p.kind === 'barracks' || p.kind === 'yard') d.lostSupply++
          }
          d.worst = Math.max(d.worst, p.max - p.hp)
        }
      }
    }
  }
  for (const d of data) {
    const { s, threats, lost, ...stats } = d
    console.log(
      JSON.stringify({
        name,
        size,
        phase,
        path: phase === 0 ? 'shared' : phase === 1 ? primary : path,
        seed,
        route,
        s,
        policy,
        ...stats,
        down: d.down / 10,
        diverted: d.diverted / 10,
        threats: threats.size,
        lost: lost.size,
        alive,
        supply: d.lostSupply / 10,
        residual: b.buildings
          .filter((p) => p.owner === s && p.hp && producer(p.kind))
          .reduce((n, p) => n + p.down, 0),
        sec,
        pvp,
      }),
    )
  }
}
const size = Number(process.argv[2] ?? 100) as Army
const events = (process.argv[3] ?? 'blood,orcs,migration,invasion').split(',') as EventName[]
const phases = (process.argv[4] ?? '0,1,2').split(',').map(Number)
const offset = Number(process.argv[5] ?? 0)
for (const phase of phases)
  for (const [i, name] of events.entries()) {
    const k = offset + (([40, 100, 250].indexOf(size) * 2 + i) % 6)
    for (const policy of (process.argv[6] ?? '0,1,2,3').split(',').map(Number))
      defend(size, PATHS[k % 6], 127 + k * 311, name, phase, policy, k % 2)
  }
