// Extra observations for the P2 controls. Pass PACE_PERSONAL=read for
// historical policies or active/reverse for a matched hands-on comparison.
// Explicitly keep all observations outside the shipped game.
import type { Battle } from '../src/game/battle'
import type { TeamView } from '../src/game/content'
import { Button, SIDES, foe, dist2, facing, isWinding, type Side, type Release } from '../src/game/model'
import { rallyWindow } from '../src/game/mastery'
import { RANKS } from '../src/game/skillRules'

// Structural extensions allow exactly this observer to run on the sealed
// pre-technique build, where the relevant statistics will stay at zero.
type Personal = TeamView & {
  riposte?: number
  rallyStrike?: number
  bashStyle?: string
  styleAt?: number
  promotions?: [number, number, string][]
}
type Mark = Release & { technique?: number; riposte?: unknown }

export function personal(g: Battle, mode: string) {
  const b = g.basin!
  const teams = b.teams as [Personal, Personal]
  const round = (seconds: number) => Math.round(seconds * 100) / 100
  const time = () => round(g.tick / 60)
  const stats = SIDES.map(() => ({
    time: [0, 0, 0, 0],
    ready: [0, 0, 0, 0],
    promoted: [] as {
      tick: number
      level: number
      gain: number
      by: string
      renown: number
      otherRank: number
      contact: boolean
      behind: number
    }[],
    overlaps: { era: 0, site: 0, kill: 0 },
    events: [] as { at: number; key: string }[],
    responses: { block: 0, parry: 0, evade: 0 },
    duelDamage: 0,
    campFirst: null as null | number,
    lowest: 0,
    recovered: false,
    losses: 0,
    primers: { parry: 0, dodge: 0, horn: 0 },
    spent: { riposte: 0, rally: 0, both: 0 },
    pushes: 0,
    extras: 0,
    calls: 0,
    dodges: 0,
    parries: 0,
    basics: 0,
    style: 'standard',
    bashes: { standard: 0, sweep: 0, thrust: 0 },
    changed: 0,
    firstMove: null as number | null,
  }))
  const previous = SIDES.map(() => ({
    kills: 0,
    era: 0,
    sites: 0,
    mastery: 0,
    horn: 0,
    rally: 0,
    riposte: 0,
    act: 'idle',
    living: g.size as number,
  }))
  const input = g.input.bind(g),
    defend = [0, 0],
    save = [0, 0]
  if (mode !== 'read') {
    if (!['active', 'reverse', 'window'].includes(mode))
      throw Error('PACE_PERSONAL accepts read, active, reverse, window')
    // Same stance and decisions in all builds. Stable inputs. A pinned
    // style is the only optional change at III, never a cooldown reset.
    g.input = (s, cmd) => {
      const h = g.heroes[s],
        enemy = g.heroes[foe(s)],
        t = teams[s]
      if (h.hp && !h.back) {
        const nearby = enemy.hp && dist2(h, enemy) < 126 ** 2 ? enemy : g.army.closest(foe(s), h, 115)
        const desired = (mode === 'reverse' || mode === 'window') !== !!s ? 'thrust' : 'sweep'
        if (
          t.mastery >= 2 &&
          t.bashStyle !== desired &&
          g.tick % 60 === 0 &&
          (t.styleAt ?? 0) <= g.tick &&
          !nearby &&
          !cmd.works &&
          !cmd.project &&
          !cmd.order &&
          !cmd.interact &&
          !cmd.dispatch &&
          h.act === 'idle'
        ) {
          Object.assign(cmd, { style: { style: desired, life: h.life } })
        }
        if (g.tick < defend[s]) cmd.held |= Button.block
        else if (nearby && h.stamina >= 32 && h.act === 'idle') {
          const tell = (nearby === enemy && isWinding(enemy)) || ('swing' in nearby && nearby.swing > 0)
          const n = g.tick % 186
          if (tell || n < 5) {
            if ((g.tick % 372 < 186 || h.dash) && !h.parry) {
              cmd.aim = facing(h, nearby)
              cmd.press |= Button.block
              cmd.held |= Button.block
              defend[s] = g.tick + 11
            } else if (!h.dash) cmd.press |= Button.dash
          } else if (!h.bash && g.tick % 37 === 0) {
            cmd.aim = facing(h, nearby)
            cmd.press |= Button.bash
          } else if (!h.horn && t.horn >= 100) cmd.press |= Button.horn
        }
      }
      if (mode === 'window' && t.mastery >= 3 && !h.back && h.hp && !h.horn && t.horn === 100) {
        // Same reverse pairing. After deciding to sound the horn, wait up
        // to three seconds for a visible group. Then support the army anyway.
        if (cmd.press & Button.horn && !save[s]) save[s] = g.tick + 180
        if (save[s]) {
          if (g.tick >= save[s] || rallyWindow(h, b.units(foe(s)))) {
            cmd.press |= Button.horn
            save[s] = 0
          } else cmd.press &= ~Button.horn
        }
      } else save[s] = 0
      input(s, cmd)
    }
  }
  const hit = g.hitHero.bind(g)
  g.hitHero = (h, from, ...args) => {
    const s = h.side,
      p = stats[s],
      before = h.hp,
      dashing = h.act === 'dash'
    const result = hit(h, from, ...args)
    if (h.back || !before) return result
    if (result === 'parry') p.parries++
    if (dashing && result === 'evade') p.dodges++
    if (from === g.heroes[foe(s)]) {
      if (result === 'block' || result === 'parry' || result === 'evade') p.responses[result]++
      p.duelDamage += before - h.hp
    }
    return result
  }
  const strike = b.interactStrike.bind(b)
  b.interactStrike = (h, move, power) => {
    if (!h.back && h.hp) {
      const p = stats[h.side]
      if (move === 'light') p.basics++
      if (move === 'bash') {
        const key = teams[h.side].bashStyle ?? 'standard'
        p.bashes[key as keyof typeof p.bashes]++
      }
    }
    return strike(h, move, power)
  }
  return {
    update() {
      if (g.tick % 30 === 0) for (const s of SIDES) previous[s].living = g.army.count(g.heroes[s])
      for (const s of SIDES) {
        const t = teams[s],
          p = stats[s],
          last = previous[s],
          h = g.heroes[s],
          e = foe(s)
        const alive = !!(h.hp && !h.back)
        const log = (key: string) => p.events.push({ at: g.tick, key })
        p.time[t.mastery]++
        if (alive) p.ready[t.mastery]++
        if (last.kills < h.kills) {
          log('kill')
          last.kills = h.kills
        }
        if (t.era !== last.era) {
          log('era')
          last.era = t.era
        }
        if (t.captures !== last.sites) {
          log('site')
          last.sites = t.captures
        }
        const behind = previous[e].living - last.living
        if (behind > p.lowest) p.lowest = behind
        if (p.lowest >= g.size * 0.25 && behind <= 0) p.recovered = true
        while (last.mastery < t.mastery) {
          const a = t.promotions?.[last.mastery]
          p.promoted.push({
            tick: g.tick,
            level: ++last.mastery + 1,
            gain: a?.[1] ?? 0,
            by: a?.[2] ?? 'unknown',
            renown: t.renown,
            otherRank: teams[e].mastery + 1,
            contact: alive && !!g.army.closest(e, h, 210),
            behind,
          })
        }
        if (h.horn > last.horn) {
          p.calls++
          log('horn')
        }
        last.horn = h.horn
        const counter = t.riposte ?? 0,
          rally = t.rallyStrike ?? 0
        if (counter > last.riposte) {
          p.primers[h.act === 'dash' ? 'dodge' : 'parry']++
          log('prime')
        }
        if (rally > last.rally) p.primers.horn++
        last.riposte = counter
        last.rally = rally
        if ((t.bashStyle ?? 'standard') !== p.style) {
          p.style = t.bashStyle ?? 'standard'
          p.changed++
        }
        if (g.camps[s] < 3000) p.campFirst ??= time()
        for (let j = g.releases.length - 1; j >= 0; j--) {
          const r = g.releases[j] as Mark
          if (r.tick < g.tick) break
          if (r.side !== s || !r.technique) continue
          if (r.technique & 1) p.spent.riposte++
          if (r.technique & 2) p.spent.rally++
          if (r.technique === 3) p.spent.both++
          if (r.riposte) p.pushes++
          if (r.secondary) p.extras++
          if (r.riposte || r.secondary) p.firstMove ??= time()
        }
      }
    },
    result(s: Side) {
      const { events, time, ready, ...report } = stats[s]
      for (const rise of report.promoted)
        for (const key of ['kill', 'site', 'era'] as const)
          if (events.some((o) => o.key === key && Math.abs(o.at - rise.tick) <= 60)) report.overlaps[key]++
      return {
        ...report,
        thresholds: [...RANKS],
        mode,
        losses: b.record[s].losses,
        secondsByRank: time.map((v) => round(v / 60)),
        commanderByRank: ready.map((v) => round(v / 60)),
      }
    },
  }
}
