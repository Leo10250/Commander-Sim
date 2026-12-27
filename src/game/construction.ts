import type { Basin } from './basin'
import type { Infantry } from './army'
import { CAMPS, MID, SIDES, dist2, foe, type Side, type Vec } from './model'
import {
  BUILDINGS,
  FAMILIES,
  FINALS,
  LANDMARKS,
  PATHS,
  TECHNIQUES,
  TYPES,
  extraSlots,
  family,
  type Building,
  type Loot,
  type Owner,
  type Plot,
  type Prize,
  type Structure,
} from './content'
import {
  buildTime,
  buildingRadius,
  PIERS,
  SITE_RADIUS,
  keyVillage,
  landmarkPoint,
  online,
  producer,
  stepChoice,
  plannedBuilding,
  openFoundation,
  techLevel,
  town,
} from './map'

const STEP = 1 / 30
const health = (kind: Building) =>
  (
    ({
      yard: 1480,
      bastion: 1620,
      fort: 2120,
      castle: 2740,
      gate: 1040,
      wall: 835,
      tower: 920,
      training: 1120,
      barracks: 1110,
      range: 975,
      smith: 1000,
    }) as Partial<Record<Building, number>>
  )[kind] ?? 1360

export class Construction {
  private b: Basin
  private owners = new Map<Structure | Loot, Infantry>()
  private firstBarracks = [false, false]
  private nextId = 0
  private bonus = [0, 0]
  private disarmed = new Set<number>()
  private disputed = new Set<number>()
  private shipping = [0, 0]
  constructor(b: Basin) {
    this.b = b
  }

  add(s: Side, site: number, kind: Building, p: Vec, built = false) {
    const max = health(kind)
    const project: Structure = {
      x: p.x,
      y: p.y,
      owner: s,
      kind,
      site,
      hp: built ? max : Math.floor(max * 0.35),
      max,
      progress: built ? 1 : 0,
      worker: -1,
      down: 0,
      upgrade: null,
    }
    this.b.buildings.push(project)
    return project
  }
  dropMajor(u: Infantry) {
    const prizes: Partial<Record<typeof u.kind, Prize>> = {
      tank: 'salvage',
      ufo: 'emitter',
      dragon: 'egg',
      wizard: 'relic',
      troll: 'survivors',
      titan: 'device',
    }
    const prize = prizes[u.kind]
    if (prize) this.drop(prize, u)
  }
  drop(kind: Prize, pos: Vec) {
    this.b.loot.push({
      x: pos.x,
      y: pos.y,
      kind,
      progress: 0,
      owner: -1,
      id: ++this.nextId,
      worker: -1,
      expires: 100,
    })
  }
  hit(b: Structure, power: number, attacker: Owner) {
    if (!b.hp || attacker === b.owner) return
    const side = b.owner
    if (
      attacker === -1 &&
      b.site === -1 &&
      (b.kind === 'yard' || ['bastion', 'fort', 'castle'].includes(b.kind))
    ) {
      if (
        !this.b.buildings.some(
          (v) =>
            v !== b &&
            v.site === -1 &&
            v.owner === side &&
            online(v) &&
            ['yard', 'bastion', 'fort', 'castle'].includes(v.kind),
        )
      )
        power = Math.min(power, b.hp - 1)
    }
    b.hp = Math.max(0, b.hp - Math.max(0, Math.round(power)))
    if (b.hp) return
    const complete = b.progress === 1 && b.down <= 0
    b.down = 9
    b.upgrade = null
    b.work = undefined
    this.release(b)
    if (attacker !== -1 && complete && producer(b.kind)) {
      this.b.award(attacker, 'production', this.b.buildings.indexOf(b))
      // A working factory contains one chassis per match. A disabled field
      // vehicle also leaves a wreck, but recovered machines never drop another.
      const id = this.b.buildings.indexOf(b)
      if (b.kind === 'factory' && !this.disarmed.has(id)) {
        this.disarmed.add(id)
        this.drop('salvage', b)
      }
    }
    this.b.say(side, 'lost', b.kind)
  }
  disable(b: Structure, seconds: number) {
    b.down = Math.max(b.down, seconds)
    this.b.say(b.owner, 'disabled', b.kind)
  }
  private release(p: Structure | Loot) {
    const u = this.owners.get(p)
    if (u && u.duty === p) u.duty = undefined
    this.owners.delete(p)
    p.worker = -1
  }
  private work(p: Structure | Loot, s: Side) {
    let worker = this.owners.get(p)
    if (!worker?.hp || worker.duty !== p || worker.detached) {
      this.release(p)
      let best = Infinity
      worker = undefined
      const t = this.b.teams[s]
      for (const u of this.b.units(s)) {
        if (
          !u.hp ||
          u.detached ||
          u.duty ||
          u.slot === t.assetSlot ||
          TYPES[u.kind].major ||
          TYPES[u.kind].air ||
          this.b.fight.locked(u) ||
          (t.pin && TYPES[u.kind].job === 'support')
        )
          continue
        // Use expected completion time, so a distant specialist does not
        // displace a nearby helper who can finish the job sooner.
        const seconds = 'site' in p ? buildTime(p.upgrade ?? p.kind) : 6
        const cost = Math.sqrt(dist2(p, u)) / Math.max(1, u.speed) + seconds / (u.kind === 'builder' ? 1.35 : 1)
        if (cost < best) {
          best = cost
          worker = u
        }
      }
      if (!worker) return 0
      worker.duty = p
      p.worker = worker.slot
      this.owners.set(p, worker)
    }
    // Measure access from the edge of the structure. A castle footprint is
    // larger than the interaction range at an ordinary foundation.
    const reach = 'site' in p ? buildingRadius(p.kind) + 30 : 57
    if (worker.stun > 0 || worker.hurt > 0 || dist2(worker, p) > reach ** 2) return 0
    const enemy = this.b.game.heroes[foe(s)]
    if ((enemy.hp && dist2(enemy, p) < 48 ** 2) || this.b.game.army.closest(foe(s), p, 35)) return 0
    return worker.kind === 'builder' ? 1.35 : 1
  }
  wreck(s: Side, l: Loot) {
    if (l.kind !== 'salvage' || l.owner !== foe(s) || l.expires <= 0) return
    this.release(l)
    l.expires = 0
    this.b.say(l.owner, 'interrupted')
    this.b.say(s, 'repelled')
    this.b.game.emit('siege', s, l)
  }
  private claim(s: Side, l: Loot) {
    const t = this.b.teams[s]
    if (
      l.owner !== -1 ||
      t.asset !== null ||
      this.b.loot.some((a) => a.owner === s) ||
      (t.major >= 0 && (l.kind === 'egg' || l.kind === 'salvage'))
    ) {
      this.b.say(s, 'full')
      return
    }
    if (
      !this.b
        .units(s)
        .some(
          (u) =>
            u.hp &&
            !u.duty &&
            !u.detached &&
            !TYPES[u.kind].air &&
            !TYPES[u.kind].major &&
            !(t.pin && TYPES[u.kind].job === 'support'),
        )
    ) {
      this.b.say(s, 'noCrew')
      return
    }
    l.owner = s
    this.b.say(s, 'recovering', l.kind)
  }
  private recover(l: Loot, s: Side) {
    const t = this.b.teams[s]
    if (((l.kind === 'egg' || l.kind === 'salvage') && t.major >= 0) || t.asset) {
      this.b.say(s, 'full')
      this.release(l)
      l.owner = -1
      l.progress = 0
      return
    }
    const u = this.owners.get(l)
    if (!u?.hp) return
    t.asset = l.kind
    if (l.kind === 'egg' || l.kind === 'salvage' || l.kind === 'survivors') {
      this.b.train(u, l.kind === 'egg' ? 'dragon' : l.kind === 'salvage' ? 'tank' : 'orc')
      t.assetSlot = u.slot
    }
    this.b.say(s, 'recovered', l.kind)
    this.release(l)
    l.expires = 0
  }
  act(s: Side, p: Plot | null) {
    if (!p) {
      this.b.say(s, 'noTarget')
      return
    }
    if (p.blocked) {
      this.b.say(s, p.blocked)
      return
    }
    const b = this.b,
      t = b.teams[s],
      i = p.target
    const action = p.action
    if (action === 'rally') {
      t.rally = i
      b.say(s, 'raised')
      return
    }
    if (action === 'sail') {
      if (!t.squad || t.ferry > 0) return
      const pier = p.x < MID.x ? 0 : 1
      this.shipping[s] = pier
      Object.assign(t.squad, PIERS[pier], { site: -1, order: undefined })
      t.ferry = 14
      b.say(s, 'ferryGo')
      return
    }
    if (action === 'cancelClaim') {
      const l = b.loot.find((a) => a.id === i)
      if (l && l.owner === foe(s)) {
        this.release(l)
        l.owner = -1
        l.progress = 0
        b.say(foe(s), 'interrupted')
        b.say(s, 'repelled')
      }
      return
    }
    if (action === 'mend' || action === 'fort' || action === 'castle') {
      const target = b.buildings[i]
      if (!target || target.owner !== s || target.down > 0) return
      target.upgrade = action === 'mend' ? target.kind : action
      if (target.hp <= 0) {
        target.hp = Math.round(target.max * 0.22)
        target.progress = 0
      }
      target.work = target.progress < 1 ? undefined : 0
      b.say(s, 'working', target.upgrade)
      return
    }
    if (!BUILDINGS.some((k) => k === action)) {
      const l = b.loot.find((a) => a.id === i)
      if (l) this.claim(s, l)
      return
    }
    const key = action as Building
    const level = techLevel(key)
    if (level) {
      const plan = t.plan
      const old = family(plan.path)
      if (level === 1) {
        const j = LANDMARKS.findIndex((k) => k === key)
        if (old !== FAMILIES[j]) {
          plan.path = PATHS[j * 2]
          if (plan.secondary === FAMILIES[j]) plan.secondary = old
        }
      } else if (level === 2) plan.path = PATHS[FINALS.findIndex((k) => k === key)]
      else plan.secondary = FAMILIES[TECHNIQUES.findIndex((k) => k === key)]
      t.queued = i
      t.location = level
      b.say(s, 'queued', key)
    } else {
      const next = this.add(s, i, key, p)
      this.work(next, s)
      b.say(s, 'working', key)
    }
  }
  private landmark(s: Side) {
    const b = this.b,
      t = b.teams[s],
      plan = t.plan
    if (
      t.phase >= 3 ||
      t.era < (t.phase ? 3 : 2) ||
      b.buildings.some((v) => v.owner === s && techLevel(v.kind) > t.phase)
    )
      return
    // Allow time to select a secondary technique after the branch opens.
    if (t.phase > 0 && b.game.tick < t.stage && t.location !== t.phase + 1) return
    const key = plannedBuilding(t)
    const index = t.queued >= 0 && b.sites[t.queued].owner === s ? t.queued : -1
    const center = index < 0 ? CAMPS[s] : b.sites[index]
    const k = stepChoice(key, plan.path)
    const pos = openFoundation(b, center, s, index < 0, k)
    this.add(s, index, key, pos)
    t.queued = -1
    t.location = -1
    b.say(s, 'working', key)
  }
  private finish(b: Structure) {
    const s = b.owner,
      t = this.b.teams[s]
    const isRepair = b.upgrade === b.kind
    b.work = undefined
    if (b.upgrade) b.kind = b.upgrade
    b.upgrade = null
    b.progress = 1
    b.hp = b.max = health(b.kind)
    const worker = this.owners.get(b)
    if (worker) worker.merit++
    this.release(b)
    const level = techLevel(b.kind)
    if (level > t.phase) {
      t.phase = level
      t.stage = this.b.game.tick + 900
    }
    if (b.kind === 'barracks' && !this.firstBarracks[s]) {
      this.firstBarracks[s] = true
      this.b.game.army.reserves[s] += extraSlots(this.b.game.size)
    }
    if (
      (b.kind === 'gate' || b.kind === 'fort') &&
      !this.b.buildings.some((w) => w.kind === 'wall' && dist2(w, b) < 84 ** 2)
    ) {
      for (const dy of [-63, 63]) this.add(s, b.site, 'wall', { x: b.x, y: b.y + dy }, true)
    }
    if (!isRepair) this.b.award(s, 'build', this.b.buildings.indexOf(b))
    this.b.say(s, isRepair ? 'repaired' : level ? 'readyTech' : 'bonus', b.kind)
  }
  private occupy(i: number, s: Side) {
    const b = this.b,
      site = b.sites[i],
      t = b.teams[s]
    site.owner = s
    site.progress = 0
    site.raising = -1
    t.captures++
    if (town(site)) b.award(s, 'capture', i)
    if (keyVillage(site)) t.rally = i
    const former = b.teams[foe(s)]
    if (former.rally === i) former.rally = -1
    if (former.queued === i) former.queued = -1
    // Occupying a forward outpost restores a light garrison on the river
    // approach. Its upgrades are independent of the camp's two outer posts.
    if (
      site.name === 'outpost' &&
      !b.buildings.some((p) => p.site === i && ['bastion', 'fort', 'castle'].includes(p.kind))
    ) {
      this.add(s, i, 'bastion', { x: site.x + (site.x < MID.x ? 148 : -148), y: site.y - 12 }, true)
    }
    for (const post of b.buildings)
      if (post.site === i && post.owner !== s) {
        this.release(post)
        if (techLevel(post.kind)) {
          const displaced = post.owner
          const j = techLevel(post.kind) - 1
          post.site = -1
          let at = landmarkPoint(CAMPS[displaced], displaced, true, j)
          for (const k of [j, (j + 1) % 3, (j + 2) % 3]) {
            at = landmarkPoint(CAMPS[displaced], displaced, true, k)
            if (!b.buildings.some((v) => v !== post && dist2(v, at) < 62 ** 2)) break
          }
          Object.assign(post, at)
          if (post.progress >= 1) {
            post.hp = 0
            post.down = 6
            post.upgrade = null
            post.work = undefined
          } else post.down = 4
        } else {
          post.owner = s
          post.hp = 0
          post.down = 6
          post.upgrade = null
          post.work = undefined
        }
      }
    if (!town(site) && site.name !== 'ferry' && !site.spent) {
      site.spent = true
      if (site.name === 'mine') this.bonus[s] = 1
      if (site.name === 'ruins') this.drop('device', site)
      if (site.name === 'den') this.drop('egg', site)
      if (site.name === 'shrine') t.ward = 30
      if (site.name === 'wagon' || site.name === 'smithy') {
        const group = b
          .units(s)
          .filter((u) => u.hp && u.slot !== t.assetSlot && !TYPES[u.kind].major && !u.duty)
          .sort((a, c) => dist2(a, site) - dist2(c, site))
          .slice(0, Math.min(6, Math.ceil(b.game.size * 0.05)))
        for (const u of group) b.train(u, site.name === 'wagon' ? 'cavalry' : 'knight')
        if (site.name === 'wagon') t.rescues += group.length
      }
      b.earn(b.game.heroes[s], 3)
    }
    b.say(s, 'siteReward')
  }
  private flags() {
    const b = this.b,
      game = b.game
    const ground = SIDES.map((s) => b.onGround(s))
    for (const [id, v] of b.sites.entries()) {
      const n = [0, 0]
      game.army.nearby(v, SITE_RADIUS, (u) => {
        if (!TYPES[u.kind].air) n[u.side]++
      })
      const present = game.heroes.map((h) => !!(h.hp && h.slot < 0 && dist2(v, h) < SITE_RADIUS ** 2))
      for (const s of SIDES) {
        const h = game.heroes[s]
        if (h.hp && h.slot >= 0 && dist2(v, h) < SITE_RADIUS ** 2) n[s]++
      }
      const threshold = SIDES.map((s) => Math.max(1, Math.min(6, Math.ceil(ground[s] * 0.075))))
      const press = SIDES.map((s) => n[s] >= threshold[s] || (!ground[s] && present[s]))
      const resist = SIDES.map((s) => present[s] || n[s] >= Math.ceil(threshold[s] * 0.65))
      const guard = b.wild.guarded(id)
      const taking: Owner = press[0] && !resist[1] ? 0 : press[1] && !resist[0] ? 1 : -1
      v.contested = guard || (v.owner === -1 ? resist[0] && resist[1] : resist[foe(v.owner)])
      if (v.owner !== -1 && press[foe(v.owner)]) this.disputed.add(id)
      if (!guard && taking !== -1 && taking !== v.owner) {
        if (v.raising !== taking) {
          v.raising = taking
          v.progress = 0
        }
        v.progress += 0.1 / 6
        if (v.progress >= 1 - 1e-6) {
          this.disputed.delete(id)
          this.occupy(id, taking)
        }
      } else {
        if (!v.contested && v.owner !== -1 && resist[v.owner] && this.disputed.delete(id))
          b.award(v.owner, 'defend', id)
        v.progress = Math.max(0, v.progress - 0.027)
        if (!v.progress) v.raising = -1
      }
    }
  }
  update() {
    const b = this.b
    if (b.game.tick % 6 === 0) this.flags()
    for (const s of SIDES) {
      const t = b.teams[s]
      if (b.game.tick % 6 === 0) this.landmark(s)
      if (t.ferry > 0) {
        t.ferry = Math.max(0, t.ferry - STEP)
        if (b.sites[3].owner !== s || b.sites[3].contested || !t.squad) t.ferry = 0
        else if (!t.ferry) {
          const pier = this.shipping[s],
            other = PIERS[foe(pier as Side)]
          for (const u of b.units(s))
            if (u.detached && u.hp && dist2(u, PIERS[pier]) < 120 ** 2) {
              u.x = other.x + (b.random() - 0.5) * 82
              u.y = other.y + (b.random() - 0.5) * 82
            }
          Object.assign(t.squad, other)
        }
      }
    }
    for (const p of b.buildings) {
      if (p.down > 0) {
        p.down = Math.max(0, p.down - STEP)
        continue
      }
      if (!p.hp || (p.progress === 1 && !p.upgrade)) continue
      const effort = this.work(p, p.owner)
      if (!effort) continue
      const bonus = this.bonus[p.owner] && p.progress < 1 ? 0.5 : 0
      this.bonus[p.owner] -= bonus ? 1 : 0
      const next = (STEP * effort) / buildTime(p.upgrade ?? p.kind) + bonus
      if (p.progress < 1) {
        p.progress = Math.min(1, p.progress + next)
        if (p.progress === 1) this.finish(p)
      } else {
        p.work = (p.work ?? 0) + next
        if (p.work >= 1) this.finish(p)
      }
    }
    for (const l of b.loot) {
      l.expires -= STEP
      if (l.expires <= 0) {
        this.release(l)
        continue
      }
      if (l.owner === -1) continue
      l.progress += (this.work(l, l.owner) * STEP) / 6
      if (l.progress >= 1) this.recover(l, l.owner)
    }
    b.loot = b.loot.filter((l) => l.expires > 0)
  }
}
