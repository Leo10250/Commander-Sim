import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Kind, type Mob } from './content'
import type { FrontierView } from './frontier'
import { dist2, type Fighter, type Vec } from './model'
import { fieldHealth, healHero, maxHealth } from './vitals'
import { WILD_ID } from './wilderness'

type Gift = 'oath' | 'volley' | 'storm'
export type Companion = {
  index: number
  name: string
  gift: Gift
  rank: 0 | 1 | 2
  earnedRank?: 0 | 1 // battlefield experience retained during a town appointment
  down: number
  trained: number
  promoted?: number
  returned?: number
  cast?: { at: number; from: Vec; targets: Vec[]; healed?: number }
}

const schools: Record<Gift, Kind> = { oath: 'knight', volley: 'horseBow', storm: 'mage' }
const point = ({ x, y }: Vec) => ({ x, y })
type Target = Mob | Infantry | Fighter

// Companions stay in the actual army. Field orders, wounds, a borrowed body
// and a post at a faraway town all move their gifts with them.
export class Fellowship {
  private roster: Companion[] = []
  private ready = new Map<Companion, number>()
  constructor(private b: Basin, private view: FrontierView) {
    view.fellowship = this.roster
    view.comrades = {}
  }

  enlist(p: Vec, name: string) {
    const gift = name === 'Aldric' ? 'oath' : name === 'Mara' ? 'volley' : 'storm'
    const index = this.b.teams[0].muster!.entered
    if (!this.b.journey!.join(p, schools[gift])) return false
    this.view.comrades![index] = name
    this.roster.push({ index, name, gift, rank: 0, down: 0, trained: 0 })
    return true
  }

  // A veteran is made in a real fight. A soldier guarding another road
  // can't be promoted for an expedition they never took part in.
  victory(m: Mob, elite: boolean) {
    const b = this.b
    const site = b.wild.post(m) ?? Math.floor((m.id - WILD_ID) / 5)
    if (!elite && b.wilderness[site]?.guards !== 0) return
    // Roadfolk only forwards enemies the nearby hero or a companion actually fought.
    // An elite defending a camp is part of that camp's deed.
    if (!b.wilderness[site] && elite && !m.divinity && !m.hardware) b.deeds?.achieve('hunt', m.id)
    const names: string[] = []
    for (const c of this.roster) {
      const u = b.units(0)[c.index]
      const body = b.game.heroes[0].slot === c.index ? b.game.heroes[0] : u
      if ((!body.hp && !c.down) || dist2(body, m) > 425 ** 2) continue
      // Survivors can pick up a wounded comrade when the last defender falls.
      if (c.down) {
        c.down = b.game.tick
        this.recover(c, u)
      }
      if (c.earnedRank ?? c.rank) continue
      if (c.earnedRank !== undefined) c.earnedRank = 1
      else c.rank = 1
      c.promoted = b.game.tick
      u.merit += 3
      this.ready.delete(c)
      names.push(c.name)
    }
    if (names.length) this.view.news = { at: b.game.tick, type: 'veteran', name: names.join(' + ') }
  }

  cache() {
    const b = this.b, h = b.game.heroes[0]
    const before = h.hp, healed: string[] = [], revived: string[] = []
    if (h.hp && !h.back) healHero(h, b.journey?.opening ? 90 : 135)
    for (const c of this.roster) {
      const u = b.units(0)[c.index]
      if (!u.hp && h.slot !== c.index) {
        // The fellowship resolves this return later on the same tick.
        if (c.down !== b.game.tick) revived.push(c.name)
        c.down = b.game.tick
      } else if (u.hp && u.hp < TYPES[u.kind].hp && dist2(u, h) < 415 ** 2) {
        u.hp = TYPES[u.kind].hp
        healed.push(c.name)
      }
    }
    return { hp: h.hp - before, healed, revived }
  }

  private recover(c: Companion, u: Infantry) {
    const b = this.b, h = b.game.heroes[0], now = b.game.tick
    if (h.slot === c.index) return
    // The wound resolves before a vacancy can be bought by a reserve wave.
    // A possessed ally or an ordinary replacement must never be duplicated.
    if (!c.down) {
      c.down = now + 600
      delete c.cast
    }
    if (now < c.down) return
    const p = b.journey?.banners?.captainHome(u) ?? (h.hp && !h.back ? h : u)
    const at = c.index * 2.4
    const { merit, leaders, rescues, stands, vacantUntil } = u
    b.enlist(u, { x: p.x + Math.cos(at) * 45, y: p.y + Math.sin(at) * 45 })
    b.constrain(u, 0)
    b.train(u, schools[c.gift])
    Object.assign(u, { merit, leaders, rescues, stands })
    // Roll back the loss now that the missing soldier has come back.
    if (vacantUntil !== undefined) {
      b.record[0].losses = Math.max(0, b.record[0].losses - 1)
      b.teams[0].muster!.losses = b.record[0].losses
    }
    c.down = 0
    c.returned = now
    u.coveredUntil = now + 90
    const news = this.view.news
    const name = news?.type === 'return' && news.at === now ? news.name + ' + ' + c.name : c.name
    this.view.news = { at: now, type: 'return', name }
  }

  private teach(c: Companion, u: Infantry) {
    if (c.trained >= 3) return
    const b = this.b
    const pupil = b.units(0).find(v => v.hp && !v.duty && !v.recovering &&
      !v.swing && v.stun <= 0 && !b.fight.locked(v) && dist2(u, v) <= 240 ** 2 &&
      (!v.trained || v.kind === 'shield' || v.kind === 'archer') &&
      !this.view.comrades![v.slot] && v.slot !== b.teams[0].crew && v.slot !== b.teams[0].assetSlot)
    if (!pupil) return
    b.train(pupil, schools[c.gift])
    pupil.inspiredUntil = b.game.tick + 300
    c.trained++
  }

  private ward(c: Companion, u: Infantry) {
    const b = this.b, h = b.game.heroes[0]
    const radius = c.rank ? 220 : 164
    const injured = b.units(0).filter(v => v.hp && v.hp < TYPES[v.kind].hp && dist2(v, u) < radius ** 2)
    // In an ordinary adventure Aldric saves a wounded hero in a fight.
    // The last half of the bar calls for shelter or a deliberate healing find.
    const threshold = b.journey?.opening ? fieldHealth(h) : maxHealth(h)
    const heal = b.journey?.opening ? (c.rank ? 60 : 36) : (c.rank ? 104 : 64)
    const protect = h.hp && !h.back && h.hp < threshold && dist2(h, u) < radius ** 2
    if (!injured.length && !protect) return
    b.fight.warn('ward', 0, u, u, radius, c.rank ? 3.5 : 2.4, 0)
    for (const v of injured) v.hp = Math.min(TYPES[v.kind].hp, v.hp + (c.rank ? 38 : 24))
    const healed = protect ? Math.round(healHero(h, heal, h.growth === undefined ? maxHealth(h) : threshold)) : 0
    const targets = injured.slice(0, 12).map(point)
    if (protect) targets.push(point(h))
    c.cast = { at: b.game.tick, from: point(u), targets, healed }
  }

  private strike(c: Companion, u: Infantry) {
    const b = this.b, chain = c.gift === 'storm'
    const targets: Target[] = []
    const gather = (v: Target) => {
      if (v.hp && dist2(v, u) <= (chain ? 405 : 305) ** 2 && !b.blocked(u, v, 0)) targets.push(v)
    }
    for (const m of b.creatures) gather(m)
    gather(b.game.heroes[1])
    b.game.army.nearby(u, 405, gather, 1)
    const path: Vec[] = []
    const count = c.rank ? 6 : 3
    for (let i = 0; i < count && targets.length; i++) {
      const from = chain && path.length ? path.at(-1)! : u
      targets.sort((a, d) => dist2(a, from) - dist2(d, from))
      const mark = targets.shift()!
      if (chain && dist2(mark, from) > (i ? 158 : 260) ** 2) break
      path.push(point(mark))
      const power = (c.rank ? 54 : 36) + (chain ? 12 : 0)
      if ('id' in mark) {
        b.wild.damage(mark, power, 0, chain, false, u)
      } else if ('formation' in mark) {
        b.fight.hurt(mark, Math.round(power * .55), u)
        if (chain && mark.hp) mark.stun = Math.max(mark.stun, .65)
      } else {
        b.game.hitHero(mark, u, power, 4, 'special')
        if (!mark.hp && !mark.back) b.gain(0, u, false)
      }
    }
    if (path.length) c.cast = { at: b.game.tick, from: point(u), targets: path }
  }

  advance() {
    const b = this.b, now = b.game.tick, h = b.game.heroes[0]
    const captains: string[] = []
    for (const c of this.roster) {
      const u = b.units(0)[c.index]
      if (c.cast && now - c.cast.at > 60) delete c.cast
      if (!u.hp) { this.recover(c, u); continue }
      // A small band can run together. A posted guard or a detached company
      // keeps its own marching speed even if its captain is far from home.
      const following = h.order === 'follow' && !u.group && !u.guard && !u.duty && !u.recovering && !b.journey?.banners?.target(u)
      u.speed = following ? (dist2(h, u) > 112 ** 2 ? 255 : 150) : u.base * TYPES[u.kind].speed
      if (u.duty || u.recovering || u.stun > 0 || b.fight.locked(u)) continue
      // In the living kingdom, appointment and local training are town
      // decisions. The old trials still promote the entire fellowship.
      if (!b.journey!.stewards && c.rank === 1 && b.journey!.seat >= 0) {
        c.rank = 2
        c.promoted = now
        captains.push(c.name)
      }
      if (!b.journey!.stewards && c.rank === 2 && now % 120 === 0) this.teach(c, u)
      if (now < (this.ready.get(c) ?? 0)) continue
      if (c.gift === 'oath') this.ward(c, u)
      else this.strike(c, u)
      if (c.cast?.at === now) {
        const interval = c.gift === 'oath' ? (b.journey?.opening ? 480 : 300) : 210
        this.ready.set(c, now + interval)
      }
    }
    if (captains.length) this.view.news = { at: now, type: 'captain', name: captains.join(' + ') }
  }
}
