import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, machine, type BasinView, type Structure, type Building, type Kind } from './content'
import { online } from './map'
import { CAMPS, dist2, foe, guardRadius } from './model'
import { HOME_RADIUS } from './homeGuard'
import { enemyKingdom } from './kingdomCombat'

export const CARE = {
  delay: 8,
  range: 146,
  ordinary: 5,
  major: 1,
  rate: 0.02,
  majorRate: 0.015,
  afterAction: 3,
}
export const services = {
  barracks: 'ordinary',
  training: 'advanced',
  foundry: 'machine',
  factory: 'machine',
  observatory: 'alien',
  sanctuary: 'arcane',
  mageTower: 'magic',
  roost: 'mythic',
  lodge: 'savage',
  warCamp: 'horde',
  lair: 'monster',
} as const
export type Facility = keyof typeof services
export function hospital(k: Building): k is Facility {
  return Object.hasOwn(services, k)
}

// A facility is chosen by actual equipment, including a captured asset.
// A living crew can service only one role at a time.
const specialists: Record<
  Exclude<(typeof services)[Facility], 'machine' | 'ordinary' | 'advanced'>,
  readonly Kind[]
> = {
  alien: ['ufo', 'aegisDrone', 'repairDrone', 'interceptor', 'plasma', 'alienGuard', 'laser'],
  arcane: ['mage', 'healer', 'spellblade', 'warder', 'tempest', 'veilKnife', 'siegeMage', 'priest'],
  magic: ['mage', 'healer', 'spellblade', 'warder', 'tempest', 'veilKnife', 'siegeMage', 'wizard'],
  mythic: ['drakeGuard', 'drakeKnight', 'fireBow', 'scout', 'priest', 'fireDrake', 'dragon'],
  savage: ['orc', 'thrower', 'beast', 'wolfRider', 'orcHunter', 'furyAxe', 'swarm', 'shaman', 'demolisher'],
  horde: [
    'orc',
    'thrower',
    'beast',
    'wolfRider',
    'orcHunter',
    'furyAxe',
    'swarm',
    'shaman',
    'demolisher',
    'troll',
  ],
  monster: ['mutant', 'spitter', 'ravager', 'regenerator', 'giant', 'behemoth', 'titan'],
}
export function treats(k: Building, kind: Kind): boolean {
  if (!hospital(k)) return false
  const service = services[k]
  switch (service) {
    case 'ordinary':
      return ['warrior', 'axe', 'hunter', 'archer', 'shield', 'pike', 'builder'].includes(kind)
    case 'advanced':
      // Special troops and machines no longer have a physical landmark.
      return !treats('barracks', kind)
    case 'machine':
      return machine(kind) && !specialists.alien.includes(kind)
    default:
      return specialists[service].includes(kind)
  }
}
export const recoversMajor = (k: Building) =>
  ['training', 'foundry', 'factory', 'observatory', 'mageTower', 'roost', 'warCamp', 'lair'].includes(k)
export const careDelay = (tick: number, u: Infantry) =>
  Math.max(0, (u.struckAt ?? 0) + CARE.delay * 60 - tick, (u.actionAt ?? -1000) + CARE.afterAction * 60 - tick)
export function licensed(view: BasinView, p: Structure) {
  if (p.vacant || p.upgrade || !hospital(p.kind) || !online(p)) return false
  if (p.site < 0) return true
  const site = view.sites[p.site]
  return !!site && site.owner === p.owner && !site.contested
}
function stationed(b: Basin, u: Infantry) {
  if (u.guard) return dist2(u, CAMPS[u.side]) <= HOME_RADIUS ** 2
  const h = b.game.armyLeader(u.side,u),
    team = b.realms?.teamFor(u) ?? b.teams[u.side]
  const order = u.group ? b.squadsFor(u)[u.group - 1] : undefined
  if (order) return order.mission === 'guard' && dist2(u, order) <= 95 ** 2
  if (team.pin && TYPES[u.kind].job === 'support') return dist2(u, team.pin) <= 110 ** 2
  if (h.order === 'charge' || (h.order === 'follow' && (!h.hp || h.moving))) return false
  return dist2(u, h.post ?? h) <= (guardRadius(b.formationSize(u.side)) + 1) ** 2
}
function ready(b: Basin, u: Infantry) {
  const t = b.realms?.teamFor(u) ?? b.teams[u.side]
  return (
    u.hp > 0 &&
    u.hp < TYPES[u.kind].hp &&
    !u.duty &&
    t.crew !== u.slot &&
    u.stun <= 0 &&
    !u.swing &&
    !b.fight.locked(u) &&
    b.game.army.chops[u.side]?.slot !== u.slot &&
    !careDelay(b.game.tick, u) &&
    stationed(b, u) &&
    !b.bites.some((q) => q.side === u.side && q.slot === u.slot)
  )
}

type Ward = { index: number; post: Structure }
export class Recovery {
  private active = new Map<Infantry, Ward>()
  private attacked = new WeakMap<Structure, number>()
  private facilities: Structure[] = []
  constructor(private b: Basin) {}
  struck(p: Structure) {
    if (!hospital(p.kind)) return
    this.attacked.set(p, this.b.game.tick)
    this.close(p)
  }
  close(p: Structure) {
    for (const [u, w] of this.active) if (w.post === p) this.release(u)
    p.beds = undefined
  }
  release(u: Infantry) {
    const w = this.active.get(u)
    if (!w) return
    const major = TYPES[u.kind].major,
      index = w.index
    const s = u.side,
      team = this.b.realms?.teamFor(u) ?? this.b.teams[s],
      beds = w.post.beds
    if (beds) {
      if (major) beds.major = false
      else beds.regular = Math.max(0, beds.regular - 1)
    }
    if (u.hp && u.hp < TYPES[u.kind].hp) {
      if (major || team.aid.interrupt < 0 || team.aid.interrupt < this.b.game.tick - 118)
        team.aid.interrupt = this.b.game.tick
    }
    if (major && team.aid.post === index) team.aid.post = -1
    this.active.delete(u)
    u.recovering = false
  }
  private serves(u: Infantry, p: Structure) {
    return u.side === p.owner && (u.side === 1 || !this.b.realms || this.b.realms.buildingOwner(p) === u.captain)
  }
  private clear(p: Structure) {
    if (!licensed(this.b, p) || this.b.game.tick - (this.attacked.get(p) ?? -1000) < 180) return false
    const other = foe(p.owner),
      h = this.b.game.heroes[other]
    if (h.hp && dist2(h, p) < 170 ** 2) return false
    const rival = enemyKingdom(this.b, p)
    if (rival !== undefined) {
      const enemy = this.b.game.captain(rival)
      if (enemy.hp && dist2(enemy, p) < 170 ** 2) return false
    }
    if (this.b.creatures.some((m) => m.hp && dist2(m, p) < 156 ** 2)) return false
    let danger = false
    this.b.game.army.nearby(p, 164, (u) => {
      if (u.hp && (u.side === other || (rival !== undefined && u.captain === rival))) danger = true
    })
    return !danger
  }
  private patientSafe(u: Infantry) {
    const other = foe(u.side),
      h = this.b.game.heroes[other]
    if (h.hp && dist2(u, h) < 103 ** 2) return false
    const rival = enemyKingdom(this.b, u)
    if (rival !== undefined) {
      const enemy = this.b.game.captain(rival)
      if (enemy.hp && dist2(u, enemy) < 103 ** 2) return false
    }
    let threat = false
    this.b.game.army.nearby(u, 95, (v) => {
      if (v.hp && (v.side === other || (rival !== undefined && v.captain === rival))) threat = true
    })
    return !threat && !this.b.creatures.some((m) => m.hp && dist2(m, u) < 95 ** 2)
  }
  // Run after movement. Never credit the first slice retroactively.
  update() {
    const b = this.b,
      tick = b.game.tick
    if (tick % 12) return
    this.facilities.length = 0
    for (const p of b.buildings) {
      if (!hospital(p.kind) || p.vacant || !online(p)) {
        if (p.beds) this.close(p)
        continue
      }
      if (!this.clear(p)) {
        if (p.beds && !p.beds.closed) this.close(p)
        p.beds = { regular: 0, major: false, closed: true }
        continue
      }
      if (!p.beds || p.beds.closed) p.beds = { regular: 0, major: false, closed: false }
      this.facilities.push(p)
    }
    for (const [u, w] of this.active) {
      const p = w.post
      if (
        !this.serves(u, p) ||
        b.buildings[w.index] !== p ||
        !p.beds ||
        p.beds.closed ||
        dist2(u, p) > CARE.range ** 2 ||
        !ready(b, u) ||
        !treats(p.kind, u.kind) ||
        !this.patientSafe(u) ||
        b.fight.blocked(p, u, u.side)
      ) {
        this.release(u)
        continue
      }
      const role = TYPES[u.kind]
      const hp = u.hp
      u.hp = Math.min(role.hp, u.hp + role.hp * (role.major ? CARE.majorRate : CARE.rate) * 0.2)
      if (u.hp > role.hp - 1e-7) u.hp = role.hp
      const team = b.realms?.teamFor(u) ?? b.teams[u.side]
      team.aid.restored += u.hp - hp
      if (u.hp >= role.hp) this.release(u)
    }
    for (const p of this.facilities) {
      const beds = p.beds!
      if (beds.regular >= CARE.ordinary && (beds.major || !recoversMajor(p.kind))) continue
      const list: Infantry[] = []
      b.game.army.nearby(p, CARE.range, (u, d) => {
        if (
          !this.serves(u, p) ||
          u.recovering ||
          !u.hp ||
          d > CARE.range ** 2 ||
          !ready(b, u) ||
          !treats(p.kind, u.kind)
        )
          return
        if (TYPES[u.kind].major ? beds.major : beds.regular >= CARE.ordinary) return
        list.push(u)
      })
      list.sort((a, v) => a.hp / TYPES[a.kind].hp - v.hp / TYPES[v.kind].hp || a.slot - v.slot)
      for (const u of list) {
        const special = TYPES[u.kind].major
        if (special ? beds.major : beds.regular >= CARE.ordinary) continue
        if (!this.patientSafe(u) || b.fight.blocked(p, u, u.side)) continue
        const index = b.buildings.indexOf(p)
        const t = b.realms?.teamFor(u) ?? b.teams[u.side]
        if (special) {
          beds.major = true
          t.aid.post = index
        } else beds.regular++
        u.recovering = true
        this.active.set(u, { index, post: p })
      }
    }
    for (const t of b.realms ? [...b.teams, b.realms.team(1)] : b.teams) {
      const u = b.units(t === b.teams[1] ? 1 : 0)[t.major]
      t.aid.wait = u?.hp && u.hp < TYPES[u.kind].hp ? Math.ceil(careDelay(tick, u) / 60) : 0
    }
  }
  // Keep the path clear for a new order on the very next step.
  waiting(u: Infantry) {
    if (!u.recovering) return false
    if (!stationed(this.b, u)) {
      this.release(u)
      return false
    }
    return true
  }
}
