import type { Basin } from './basin'
import { enemyKingdom, rivalInRange } from './kingdomCombat'
import type { Infantry } from './army'
import { legion } from './stand'
import { TYPES, type Kind } from './content'
import type { FrontierTown } from './frontier'
import { dist2, foe, type Side } from './model'
import { healHero } from './vitals'
import { rosterLimit, paidSlot } from './muster'
import { wildPlaces, wildRecruits } from './wilderness'
import { receivingSquad } from './workshop'

export const specialty = {
  orchard: 'healer', forge: 'knight', raider: 'outrider', orc: 'giant',
} as const satisfies Record<FrontierTown['culture'], Kind>

// A local enlistment issues the same identities and consumes the same
// vacancies as a home wave. A replacement needs a recovered slot and stock.
export function volunteer(b: Basin, town: Pick<FrontierTown,'x'|'y'|'recruits'> & {id?:number}, s: Side, batch = false) {
  const { army, heroes, tick } = b.game, h = heroes[s], t = b.teams[s]
  const realms = !s ? b.realms : undefined
  if (realms && (town.id===undefined || b.frontier!.towns[town.id]!==town || !realms.held(b.frontier!.towns[town.id]))) return
  const roster = b.units(s), m = t.muster!, cap = b.fieldLimit(s), base = rosterLimit(t.era, m)
  if (!realms && (s || !b.journey?.unliving ? army.count(h) >= cap : !b.journey.unliving.vacancies())) return
  const first = m.entered < base
  const u = first ? roster[m.entered] : army.reserves[s] > 0 && roster.find(v =>
    !v.hp && v.slot !== h.slot && (!batch || !b.companion(v)) && paidSlot(v.slot, m.entered, cap - base, m) &&
    v.vacantUntil !== undefined && v.vacantUntil <= tick)
  if (!realms && !u) return
  for (let i = 0; i < (batch ? 48 : 16); i++) {
    const a = (i + town.recruits) * 2.4
    const radius = 82 + Math.floor(i / 16) * 34
    const p = { x: town.x + Math.cos(a) * radius, y: town.y + Math.sin(a) * radius }
    // The search grid won't contain the rest of this class until the next tick.
    if (batch ? roster.some(v => v.hp && dist2(v,p) < 18 ** 2) : army.closest(s,p,18)) continue
    if ((h.hp && dist2(h, p) < 18 ** 2) || !b.supply.clear(s, p)) continue
    if (realms) return realms.recruit(p, 'shield')
    if (!u) return
    if (first) {
      m.entered++
      m.staged = Math.min(m.staged, base - m.entered)
      b.enlist(u, p)
    } else {
      army.reserves[s]--
      m.paid++
      b.arrive(u, 0, p)
    }
    if (!s && b.game.partner) u.captain = b.game.claimant(town)
    return u
  }
}

// Reinforce the actual company holding the square. If it marches
// away, the next volunteers march to the commander's army instead.
export function joinCompany(b: Basin, town: FrontierTown, u: Infantry) {
  const squads = b.squadsFor(u)
  const group = receivingSquad(town, squads)
  if (!group) return
  const q = squads[group - 1]!
  u.group = group
  q.start++
  q.left++
}

// A town's first volunteer joins once. The ownership counter resets on
// capture, but liberating the same square mustn't grant another recruit.
function recordVolunteer(b: Basin, town: FrontierTown, u: Infantry) {
  const j = b.journey
  if (!j?.opening || u.side !== 0) return
  if (j.founded) {
    if (!j.guilds.member(u)) j.report({kind:'levy', town:town.id, role:u.kind, squad:u.group})
    return
  }
  j.opening.pledgedVolunteers.add(town.id)
  j.report({kind:'volunteer', town:town.id, role:u.kind, squad:u.group})
}

function recruit(b: Basin, town: FrontierTown, s: Side) {
  const t = b.teams[s]
  const j=b.journey
  const company=j && town.site>=0 && s===0
    ? town.culture==='forge'?legion:['healer','pike','archer','archer'] as const : undefined
  const forming=company && town.recruits<company.length
  const wave = forming || (j?.opening && !s) ? 1 : !town.recruits || town.rank >= 3 ? 2 : 1
  for (let i = 0; i < wave; i++) {
    if(s && j?.memory && town.population<=8)break
    // Ordinary villages can still outfit a local foot soldier. Captured
    // camps and stockades wait for a vacancy instead of changing veterans.
    const fresh = volunteer(b, town, s)
    if (!fresh && s === 0 && (town.wild >= 0 || company)) break
    const u = fresh ?? b.units(s).find(v =>
      v.hp && !v.trained && !v.duty && !v.recovering && !v.swing && v.stun <= 0 &&
      v.slot !== t.crew && v.slot !== t.assetSlot && !b.fight.locked(v) && dist2(v, town) < 145 ** 2)
    if (!u) break
    if (fresh) joinCompany(b, town, u)
    // Refugees teach a second craft without replacing the town's own.
    const role=town.quarter && town.recruits%3===2 ? town.quarter : town.culture
    if(!fresh || !j?.guilds.enlist(u,town)){
      b.train(u,company?.[town.recruits] || j?.civilization.court.apprentice(town) || (s===0 && j?.student(town)) || specialty[role])
      j?.war.enlist(u,town.wild,town.recruits)
    }
    j?.legion.enlist(u,town)
    if (fresh) {
      if(s && j?.memory)town.population--
      recordVolunteer(b, town, fresh)
    }
    town.recruits++
    town.enlisted = b.game.tick
  }
}

// The settlement keeps its own fighting style through a change of ruler,
// even after the last company moves on. Siege warnings are real, dodgeable
// attacks and use the same damage resolution as the troops and towers.
function defend(b: Basin, town: FrontierTown, s: Side) {
  const { fighters, army } = b.game, rank = town.rank
  if (town.culture === 'orchard') {
    const rival = enemyKingdom(b, town)
    for (const h of fighters) if (h.side === s && h.hp && !h.back &&
        b.game.ownerOf(h) !== rival && dist2(h, town) < 270 ** 2)
      healHero(h, 24 + rank * 8)
    army.nearby(town, 270, u => {
      if (rival !== undefined && u.captain === rival) return
      u.hp = Math.min(TYPES[u.kind].hp, u.hp + 8 + rank * 2)
    }, s)
    return
  }
  const e = foe(s), enemy = b.game.nearestHero(e, town), reach = 255 + 24 * rank
  const threat = enemy.hp && dist2(enemy, town) < reach ** 2 ? enemy :
    army.closest(e, town, reach) ?? b.creatures.find(m => m.hp && dist2(m, town) < reach ** 2)
  const mark = rivalInRange(b, town, reach, threat)
  if (!mark) return
  if (town.culture === 'orc') b.fight.warn('slam', s, town, mark, 105, .96, 58 + rank * 8)
  else if (town.culture === 'raider') b.fight.warn('volley', s, town, mark, 80, .63, 36 + rank * 6)
  else b.fight.warn('towerShot', s, town, mark, 62, .7, 22 + rank * 4)
}

export function advanceRule(b: Basin, towns: FrontierTown[]) {
  if (!b.game.soloGrowth) return
  const tick = b.game.tick
  for (const town of towns) {
    if (town.owner === -1 || town.population <= 0) continue
    if (tick % 180 === 0) defend(b, town, town.owner)
    if (b.realms && town.owner===0) continue // each town trains for its own captain
    if (town.owner === 1 && b.journey?.conquest?.rival) continue
    const opening = town.owner === 0 && b.journey?.opening
    // The first volunteer keeps the pledge personal. Once crowned, TownDrill
    // issues the local classes, including the remaining stockade recruits.
    if (opening && b.journey!.banners && b.journey!.founded) continue
    if (opening && !b.journey!.founded && opening.pledgedVolunteers.has(town.id)) continue
    const interval = (b.journey?.memory ? 46 - town.rank*2 : (opening ? 38 : 24) - town.rank * 3) * 60
    // One volunteer makes the pledge personal. The rest stay to defend
    // and work until coronation, then join on the town's normal clock.
    if (opening && town.recruits && (!b.journey!.founded ||
        tick - Math.max(town.enlisted, b.journey!.foundedAt) < interval)) continue
    if (town.owner === 0 && town.wild >= 0) {
      const wild = b.wilderness[town.wild]
      if (wild.trained < wildRecruits(wildPlaces(b)[town.wild].kind)) {
        const u = wild.claim === -1 && b.safe(town, 0) && b.wild.frontier.depart(b, town.wild)
        if (u) {
          joinCompany(b, town, u)
          recordVolunteer(b, town, u)
          town.recruits++
          town.enlisted = tick
        }
        continue
      }
      // Retaking a town never restarts its founding company or bypasses
      // the normal volunteer interval.
      if (b.wandering(0) || tick - town.changed < interval) continue
    }
    const volunteers=b.journey && town.site>=0 && town.owner===0 ? town.culture==='forge'?legion.length:4 : 2
    if(!opening && volunteers>2 && town.recruits<volunteers){
      if(!town.danger && (!town.enlisted || tick-town.enlisted>=12))recruit(b,town,town.owner)
      continue
    }
    if (b.wandering(town.owner) && town.recruits>=volunteers) continue
    if (town.danger || (town.enlisted && tick - town.enlisted < interval)) continue
    if (tick === town.changed || tick % 60 === 0) recruit(b, town, town.owner)
  }
}
