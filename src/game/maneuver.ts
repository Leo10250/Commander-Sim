import { travelFactor } from './atlas'
import { enemyKingdom, enemySummons, isSummon, rivalBuilding } from './kingdomCombat'
import { cityHostiles } from './cityWatch'
import { flyWithCompany } from './aerie'
import { breachGoal, breachTarget, campaignAssaults, captainFocus, flagDefenses, nearestDefense, openBreach, type FocusTarget as Target } from './breach'
import { ramPower, roleRadius, steerTank } from './weapons'
import { HOME_RADIUS, guardPost, homeAlarm } from './homeGuard'
import { hornInterval } from './skillRules'
import { attend,guardPulse,prey,contactPower,followThrough } from './specialists'
import { majorIntent } from './majors'
import { rotationGoal } from './rotation'
import { marshalStation } from './marshal'
import { FORCED_MARCH, rivalStation } from './initiativeTypes'
import type { Infantry } from './army'
import type { Basin } from './basin'
import type { Traveller } from './frontier'
import { isTraveller } from './contact'
import type { Formation } from './formation'
import {
  CAMPS,
  FIELD,
  CAMP_RADIUS,
  SIEGE_RADIUS,
  clamp,
  dist2,
  facing,
  foe,
  homeSign,
  type Side,
  type Vec,
} from './model'
import { TYPES, isSupport, type Mob, type Structure } from './content'
import { contact, edgeOf, inside, layout, MAX_HALF_SPAN, portal, sideOf, WALL_FACE } from './rampart'
import { activeTechnique, aroundAllies, buildingRadius, fortification, isWater, station, waypoint } from './map'
import { bankMeeting, mountedSpeed } from './mountedOrders'

const dt = 1 / 30
export const marks = new WeakMap<Infantry, Target>()

function focusPoint(b: Basin, u: Infantry, target: Target) {
  const spec = TYPES[u.kind]
  if (!target.hp || spec.attack === 'heal') return
  const post = 'site' in target ? target : undefined
  if (spec.air && post && (post.kind === 'gate' || post.kind === 'wall')) return
  const flyer = 'formation' in target && TYPES[target.kind].air ? target : undefined
  if (flyer && !spec.air && spec.reach < 100 && flyer.retiring <= 0) return
  const at = post ? contact(post, u) : target
  if (dist2(u, at) > 400 ** 2) return
  if (spec.air || flyer || spec.attack === 'shell' || !b.fight.blocked(u, at, u.side, post)) return at
  // At a shared corner the adjacent wall can cover the nearest point.
  // Check a real second line of fire, and use that point for range too.
  if (post?.span !== undefined && dist2(u,post) <= 400 ** 2 && !b.fight.blocked(u,post,u.side,post)) return post
}

function hurt(b: Basin, u: Infantry, mark: Target | undefined, at: Vec, short=false, batter=false) {
  const s = u.side,
    e = foe(s),
    t = b.realms?.teamFor(u) ?? b.teams[s],
    spec = TYPES[u.kind],
    g = b.game
  const h = g.heroes[s]
  const technique=activeTechnique(b,s)
  const damage = spec.damage * b.arms.attack(u) * (technique === 'savage' && u.hp < spec.hp * 0.7 ? 1.28 : 1)
  const glow = technique === 'arcane'
  const kind = spec.attack
  const big =
    kind === 'charge' ||
    kind === 'beam' ||
    kind === 'dive' ||
    kind === 'shell' ||
    kind === 'spell' ||
    kind === 'slam'
  const siege = mark && 'site' in mark
  u.swing = 0.24
  u.actionAt=g.tick
  u.dir = facing(u, at)
  if (!mark) {
    if (spec.air) return
    g.campHit(e, kind === 'ram' ? 25 : big ? 15 : spec.reach > 100 ? 4 : 7, u)
  } else if (isTraveller(mark)) {
    if (kind === 'arrow' || kind === 'shot') b.fight.tracer(kind,s,u,at)
    mark.hp=Math.max(0,mark.hp-Math.round(damage*(big?.86:.62)))
    if(!mark.hp)u.merit++
  } else if (big) {
    const lane = kind === 'charge' || kind === 'beam'
    const reach = short && kind==='charge' ? Math.min(114,Math.sqrt(dist2(u,at))+17) : spec.reach+20
    const to = lane
      ? { x: u.x + Math.cos(u.dir) * reach, y: u.y + Math.sin(u.dir) * reach }
      : mark
    const radius = roleRadius(u.kind, glow)
    if (
      !b.fight.warn(
        kind,
        s,
        u,
        to,
        radius,
        kind === 'shell' ? 1.37 : 1.11,
        Math.round(damage * (glow ? 1.15 : 1)),
        u,
      )
    ) {
      u.wait = 0.28
      return
    }
  } else {
    if (kind === 'arrow' || kind === 'shot') b.fight.tracer(kind, s, u, at)
    if (siege) {
      const impact = kind === 'ram' ? ramPower(u.kind) : damage * (spec.reach >= 100 ? 0.33 : 0.8)
      b.land.hit(mark, batter && kind === 'ram' ? impact * 2 : impact, s, u)
    } else if ('id' in mark) {
      if (isSummon(mark)) b.journey!.unliving.damage(mark, Math.round(damage), u)
      else if (b.wild.damage(mark, Math.round(damage), s, false, false, u)) u.merit += 2
    } else if ('formation' in mark) {
      const hit=damage * contactPower(u,mark) * .34
      if (b.fight.hurt(mark,hit,u))u.merit++
      followThrough(b,u,mark,hit)
    } else {
      const hp = mark.hp
      g.hitHero(mark, u, Math.round(damage * 1.42), 3)
      if (hp > 0 && !mark.hp && !mark.back) b.gain(s, u)
    }
  }
  if (spec.job === 'raid' && u.kind !== 'hunter') u.retiring = 1.8
  u.wait =
    spec.period * ((u.inspiredUntil??0)>g.tick?.85:1) *
    (u.kind==='furyAxe'&&u.hp<spec.hp*.65?.70:1) * (0.91 + b.random() * 0.2) * (h.buff > 0 ? hornInterval(t) : 1)
}

function select(b: Basin, u: Infantry, home: Vec, direct: boolean, defend: number, back: boolean, summons: Mob[], wardens?:Traveller[], breach?: Structure, site?:number) {
  const s = u.side,
    e = foe(s),
    g = b.game,
    spec = TYPES[u.kind]
  const raider = spec.job === 'raid' && u.kind !== 'hunter'
  const siege = spec.attack === 'ram' || spec.attack === 'shell'
  const range = spec.reach
  const far = range >= 100
  const distance = u.duty ? 32 : far ? range + 19 : raider ? 172 : siege ? 231 : 111
  let mark: Target | undefined,
    best = Infinity
  const pick = (v: Target, d: number, bias = 1, radius = 0) => {
    if (!v.hp || d * bias >= best || d > (distance + radius) ** 2) return
    const onPath = (v.x - u.x) * (home.x - u.x) + (v.y - u.y) * (home.y - u.y) > 0
    const near = d < (range + radius) ** 2
    if (!near && !direct && ((back && !onPath) || (defend && dist2(home, v) > defend ** 2))) return
    if (!near && back && d > 81 ** 2) return
    if (!spec.air && spec.attack!=='shell' && !('formation' in v && TYPES[v.kind].air) &&
       (far||b.navigation.active) && b.fight.blocked(u,'site' in v?contact(v,u):v,s,'site' in v?v:undefined))return
    best = d * bias
    mark = v
  }
  // Both main forces can converge on a giant. Recall and defensive
  // stations keep their normal leash, so retreat is still an order.
  if(!u.duty && !u.group && !u.guard && b.event?.name==='giants' && b.event.active) {
    for(const m of b.creatures) if(m.kind==='colossus' && m.hp) pick(m,dist2(u,m),1,20)
    if(mark)return mark
  }
  const enemy = g.nearestHero(e, u)
  pick(enemy, dist2(u, enemy), 0.86)
  const rival = enemyKingdom(b, u)
  if (rival !== undefined) {
    const commander = g.captain(rival)
    pick(commander, dist2(u, commander), 0.86)
  }
  g.army.nearby(u, distance, (v, d) => {
    if (v.side === s && v.captain !== rival) return
    if (!far && !spec.air && v.retiring <= 0 && TYPES[v.kind].air) return
    const priority = raider && (isSupport(v.kind) || v.duty) ? 0.22 : siege ? 1.45 : 1
    pick(v, d, priority*prey(u,v))
  }, rival === undefined ? e : undefined)
  if(wardens)for(const v of wardens)if(v.hp&&Math.abs(u.x-v.x)<=distance)pick(v,dist2(u,v))
  for (const m of summons) if (m.hp && Math.abs(u.x-m.x) <= distance) pick(m,dist2(u,m))
  for (const m of b.targets.at(u,distance,b.creatures)) {
    const dx = u.x - m.x
    if (Math.abs(dx) > distance) continue
    const dy = u.y - m.y
    const d = dx * dx + dy * dy
    if (d < distance ** 2) pick(m, d, m.kind === 'guard' ? 1.2 : 0.94)
  }
  const squad = u.group && b.squadsFor(u)[u.group-1]
  const priority = breach ?? (squad && squad.post >= 0 ? b.buildings[squad.post] : undefined)
  let passage:boolean|undefined
  const limit = distance + MAX_HALF_SPAN + WALL_FACE
  for (const p of b.plots.at(u,limit,b.buildings))
    if (p.hp && (p.owner === e || rivalBuilding(b, p, rival))) {
      if (Math.abs(u.x - p.x) > limit || Math.abs(u.y - p.y) > limit) continue
      if(spec.air && (p.kind==='gate'||p.kind==='wall'))continue
      // A camp order never authorizes a siege of a town along the way.
      // Outside the ring only the agreed entry is fair game. Inside it,
      // fight the defenders and buildings without turning back to the wall.
      if(site!==undefined){
        if(p.site!==site)continue
        if((p.span!==undefined || breach) && p!==breach)continue
      }
      const at=contact(p,u)
      if(p.span!==undefined){
        if (breach && p.site === breach.site && p !== breach) continue
        if(dist2(u,at)>(distance+WALL_FACE)**2) continue
        // Use a clear breach into the objective before considering intact
        // sections. A deliberate siege order can still name a specific gate.
        if(p!==priority&&inside(layout(p.site,p.owner)!,home) && (passage??=!b.navigation.cuts(u,home,s))) continue
      }
      const bias = siege ? p.kind==='gate'?.016:.06 : spec.air?.21:fortification(p.kind) ? 0.86 : 1.46
      // A column approaching a breach follows the shared route. Only stop
      // to batter another section when it actually bars the way.
      if (p!==priority && p.span!==undefined && !siege && p.kind==='wall' && !far && dist2(u,at)>(range+WALL_FACE)**2 && p.hp>p.max*.32)continue
      pick(p, dist2(u,at), (p===priority?.0001:bias)*(p.hp<p.max*.32?.22:1), p.span===undefined?buildingRadius(p.kind):WALL_FACE)
    }
  return mark
}

export function maneuver(b: Basin, s: Side, group: Formation) {
  const g = b.game,
    hero = g.armyLeader(s),
    e = foe(s),
    camp = CAMPS[e],
    team = b.teams[s]
  const dir = homeSign(s), push = hero.order === 'charge'
  const company = !s && g.partner ? b.units(s).filter(u=>u.captain===g.seatId) : b.units(s)
  const tactics = s ? undefined : b.journey?.banners?.tactics
  const summons = [...enemySummons(b, s, g.seatId),...cityHostiles(b,s)]
  const wardens=s||g.kingdoms==='war'?b.frontier?.view.folk?.filter(v=>
    v.posted&&v.hp&&(s||b.realms?.owner(b.frontier!.towns[v.home])===foe(g.seatId))):undefined
  const mount = !s && mountedSpeed(b.journey)
  const overWater = mount && isWater(hero,b.freeze)
  const charging = push || !!tactics?.charging
  // Before contact, Charge advances along the current latitude. No
  // hidden camp coordinates are used to steer a search party.
  const ford=b.kingsford
  const called = captainFocus(b, hero)
  const square = !s && hero.hp ? flagDefenses(b,hero) : undefined
  const gap = openBreach(b, hero)
  const ring = gap && layout(gap.site, gap.owner)
  const crossed = ring && inside(ring, hero)
  // If the captain pauses in the opening, clear the mouth of the breach
  // without turning Follow into an advance on the far side of town.
  const threshold = gap && !crossed && !hero.moving && dist2(hero,gap) <= 55 ** 2
    ? portal(edgeOf(gap)!, 1, 30) : undefined
  const local = !ford && g.growth && charging && hero.hp > 0 ? breachTarget(b,s,hero) : undefined
  const nearby = charging && gap && (local?.site === gap.site || !local && crossed) ? gap : local
  const war=b.journey?.conquest
  const invasion=s?war?.invasion:undefined
  const counter=s?war?.rival?.siege?.occupation?.counter:undefined
  const counterGroup=counter&&(counter.phase==='march'||counter.phase==='battle')&&
    team.squads[counter.group-1]?.ordered===counter.ordered?counter.group:undefined
  const marshal=war?.rival?.marshal
  const approaching=(marshal?.hits||war?.invasion?.counter)&&(war?.invasion?.stage==='march'||war?.invasion?.stage==='battle')
  // A countercharge meets the visible attacking ranks first. Otherwise
  // Charge fans out toward the distant capital and misses the column.
  const intercept=!s&&approaching&&charging&&!nearby&&b.units(1)
    .filter(u=>u.hp&&u.group===3&&dist2(u,hero)<980**2&&b.survey[0].live(u))
    .sort((a,c)=>dist2(a,hero)-dist2(c,hero))[0]
  const screen=invasion?.stage==='battle'&&g.tick-invasion.since<60*18&&
    b.units(s).some(v=>v.hp&&v.group===3&&TYPES[v.kind].attack==='ram')
  const assaults = (!s||invasion||counterGroup) && g.soloGrowth && b.journey?.opening && !ford ?
    campaignAssaults(b,charging,nearby,s) : undefined
  const breach = assaults?.[0]?.entry?.face ?? nearby
  const opening = breach && !breach.hp ? edgeOf(breach) : undefined
  const entry = opening && portal(opening, 1, 40)
  // The campaign entry only redirects soldiers still outside. A defender
  // repairing the gate must not pull attackers out of the courtyard.
  const objective = !s && b.journey?.peaceAt!==undefined ? hero : ford ? ford.target : breach ? breachGoal(b,s,breach,!!assaults?.[0]) :
    team.sightedAt!==undefined ? camp : { x: dir < 0 ? 535 : FIELD.width-535, y: hero.y }
  const nearCamp = !!g.camps[e] && hero.order === 'follow' && dist2(hero, camp) <= SIEGE_RADIUS ** 2
  const hold = hero.order === 'hold' ? (g.growth ? group.radius : 125) : 0
  const alarm = homeAlarm(b, s)
  // A pouncing pack can land behind the front line, outside the soldiers'
  // ordinary search radius. Check the captain's immediate area once per company.
  let threat:Mob|undefined, danger=96**2
  if(!s && b.journey && hero.hp && !hero.back) {
    for(const m of b.targets.at(hero,96,b.creatures)) {
      if(!m.hp || m.kind!=='wolf')continue
      const d=dist2(m,hero)
      if(d<danger){threat=m;danger=d}
    }
  }
  const escorts:(Infantry|undefined)[]=[]
  if(team.squads.some(q=>q?.mission==='siege')){
    for(const v of company)if(v.hp&&!v.away&&v.group&&(TYPES[v.kind].attack==='ram'||TYPES[v.kind].attack==='shell'))escorts[v.group]??=v
  }
  const fronts:(Infantry|undefined)[]=[]
  for(const v of company){
    if(!v.hp || v.away || v.duty || v.guard || (s?rivalStation(b,v):b.journey?.banners?.target(v)) || TYPES[v.kind].job!=='line')continue
    const prev=fronts[v.group]
    if(!prev||dist2(v,objective)<dist2(prev,objective))fronts[v.group]=v
  }
  for (const u of company) {
    if (!u.hp || u.away) continue
    u.hurt = Math.max(0, u.hurt - dt)
    u.swing = Math.max(0, u.swing - dt)
    u.wait -= dt
    u.stun -= dt
    u.retiring -= dt
    u.vx = u.vy = 0
    u.moving = false
    if (u.recovering&&b.recovery.waiting(u))continue
    // Keep the windup and the attack on the same spot. A charge starts
    // from its painted line, even when the rest of the company moves on.
    const windup=b.journey?.guilds.member(u)?.cast
    if(windup){
      u.dir=facing(u,windup.to)
      continue
    }
    if (u.stun > 0 || g.army.chops[s]?.slot === u.slot || b.fight.locked(u) || b.journey?.war.held(u) || b.journey?.sky.held(u)) continue
    const k = u.kind,
      spec = TYPES[k]
    const raid = spec.job === 'raid' && k !== 'hunter'
    const support = spec.job === 'support' || spec.attack === 'heal'
    const segment = u.group ? b.squadsFor(u)[u.group-1] : null
    const home = u.guard && !u.duty ? CAMPS[s] : null
    const post=s?rivalStation(b,u):b.journey?.banners?.target(u)
    const watch=!s&&post&&b.journey?.banners?.guardTown(u)
    const directive=tactics?.directive(u)
    const attacking=directive ? directive==='charge' : push
    const follow=(directive??hero.order)==='follow'
    const riding = mount && follow && !segment && !u.duty && !home &&
      (!post || directive==='follow' || (!s && !b.journey!.banners!.rally && !b.journey!.banners!.stationed(u)))
    const pin = !post && !u.guard && !segment && isSupport(k) ? team.pin : null
    const relief=ford?.relief(u)
    const stationOrder=s&&marshal?marshalStation(marshal,u,g.tick):undefined
    const focus = u.duty ?? stationOrder ?? segment ?? home ?? post ?? pin
    // A called garrison still has a temporary rendezvous until it catches
    // its captain. A town watch, a planted standard or a squad has its own job.
    const following = follow && !u.group && !u.duty && !home && !pin &&
      (!post || directive==='follow' || (!s && !b.journey!.banners!.rally && !b.journey!.banners!.stationed(u)))
    const passage = following && !spec.air ? gap : undefined
    const responding = called && (following || push && !directive && !focus) &&
      (!u.rotation || g.tick >= u.rotation.until) && dist2(u,hero)<=400**2 ? called : undefined
    const calledPoint = responding && focusPoint(b,u,responding)
    const preferred = calledPoint ? called : undefined
    const advance =
      (!focus && (attacking||nearCamp||!!relief)) ||
      !!(segment && segment.mission==='attack' && dist2(segment, camp) < SIEGE_RADIUS ** 2)
    const original = hero.post ?? hero
    const campaign = square && following ? square :
      !stationOrder&&(segment || (!focus && attacking)) ? assaults?.[u.group] : undefined
    const entryPlan = campaign?.entry
    const outside = entryPlan && !spec.air && !inside(entryPlan.ring,u)
    // Don't send a hundred foot soldiers into the same tower volley.
    // Form up behind the rams until the gate falls or the engines are lost.
    const waiting=screen&&u.group===3&&outside&&entryPlan.face?.hp&&
      spec.attack!=='ram'&&spec.attack!=='shell'?edgeOf(entryPlan.face):undefined
    const assault = campaign ? (outside&&!waiting ? entryPlan.face : undefined) : attacking && !focus && !spec.air ? breach : undefined
    const active = outside ? entryPlan.point : focus ?? (advance ? (nearCamp&&!attacking ? camp : objective) : original)
    if(!post && b.journey && (b.journey.grove.move(u) || b.journey.iron.move(u)))continue
    if(k==='wolfRider'&&b.journey&&!focus&&follow){
      const escort=b.journey.civilization.gardens.escortGoal(u)
      if(escort){
        marks.delete(u)
        const to=b.navigation.roam(u,escort),dx=to.x-u.x,dy=to.y-u.y
        const distance=Math.hypot(dx,dy)
        if(distance>2){
          const speed=(u.slowedUntil??0)>g.tick?270:340
          const scale=Math.min(1/dt,speed/distance)
          u.dir=Math.atan2(dy,dx)
          u.vx=dx*scale;u.vy=dy*scale
          u.moving=true
        }
        continue
      }
    }
    if (!s && b.journey && !post && !u.guard && !u.duty && !u.rotation && !segment?.scout &&
        !((g.partner||riding) && !segment && !attacking && (hero.post || follow && dist2(u,hero)>(group.radius+12)**2)) &&
        (k==='wolfRider'||k==='outrider'||k==='giant'||k==='fireDrake')) {
      // Allow a flanking run while fighting. A recall or running away
      // from the engagement immediately hands control back to formation.
      const leaving = segment?.mission==='return' ||
        (!focus && follow && group.moving && dist2(u,hero)>(group.radius+48)**2)
      const radius = segment ? 222 : hero.post && !attacking ? Math.max(group.radius,155) : 330
      if (k==='fireDrake'
        ? flyWithCompany(b,u,active,advance&&!focus,leaving,radius,preferred && !isTraveller(preferred) ? preferred : undefined)
        : b.journey.war.recruit(u,active,advance&&!focus,leaving,radius,preferred)) continue
    }
    let tx = active.x,
      ty = active.y
    if (!focus) {
      if (ford && (advance || ford.waiting(u))) {
        const slot=ford.station(u)
        tx=slot.x
        ty=slot.y
      } else if (outside || assault) {
        if (!campaign && opening && entry && sideOf(opening, u) < 18) {
          tx = entry.x
          ty = entry.y
        }
      } else if (advance && intercept && dist2(u,intercept)<800**2) {
        tx=intercept.x
        ty=intercept.y
      } else if (advance) {
        const d = Math.abs(u.x - objective.x)
        const widening = clamp((d - 140) / 560, 0, 1)
        ty += u.row * 22 * widening
        if (raid && d > 390) ty += (u.row > 0 ? 1 : -1) * 85
      } else {
        tx = group.center.x + u.formation.x
        ty = group.center.y + u.formation.y
        if (support || u.kind === 'builder') {
          // Stable, staggered rear arc instead of three compressed columns.
          // A position belongs to a slot even when its neighbors are reassigned.
          const angle=((u.slot*.61803398875+.5)%1-.5)*2.54
          const radius=(group.radius-(follow?21:32))*Math.sqrt(.12+.88*((u.slot*.41421356237+.35)%1))
          const behind=radius*Math.cos(angle),
            across=dir*radius*Math.sin(angle)
          const heading = follow ? group.direction : { x: dir, y: 0 }
          tx = original.x - heading.x * behind - heading.y * across
          ty = original.y - heading.y * behind + heading.x * across
        }
      }
    } else if(waiting){
      const across=((u.slot*7)%19-9)*26
      const back=118+(Math.floor(u.slot/19)%7)*23
      tx=waiting.x-waiting.nx*back+waiting.dx*across
      ty=waiting.y-waiting.ny*back+waiting.dy*across
    } else if (home) {
      const post = guardPost(u, alarm)
      tx = post.x
      ty = post.y
    } else if (!u.duty && !post && !outside && !stationOrder) {
      const a = u.slot * 2.4,
        r = pin ? Math.sqrt(u.slot % 38) * 14 : 18 + (u.slot % 4) * 14
      tx += dir * Math.cos(a) * r
      ty += Math.sin(a) * r
    }
    const holdPost = directive==='hold' && !!post
    const closeToLine = dist2(u, active) < (home ? HOME_RADIUS : holdPost ? 75 : post ? 190 : focus ? 112 : group.radius + 24) ** 2
    const protect = threat?.hp && follow && !focus && !hero.post && !u.rotation &&
      spec.attack!=='heal' && !spec.major && spec.attack!=='ram' && spec.attack!=='shell' &&
      dist2(u,hero)<=Math.max(200,group.radius+24)**2 &&
      (spec.air || !b.fight.blocked(u,threat,s)) ? threat : undefined
    // A guard dispatch normally pushes past incidental enemies en route.
    // Vaska's line has orders to fight through the opposing army.
    const engage=s&&approaching&&u.group===3&&!outside&&!waiting
    const recall = segment?.mission==='return' || (!advance && !closeToLine && !protect && !preferred && !engage) || !!u.duty
    let mark: Target | undefined
    // Spend the wide search only when a ranged unit is about to shoot. A
    // pinned crew remains on its own anchor even as the main army charges.
    if(!u.duty){
      guardPulse(b,u)
      if(spec.attack==='heal'&&u.wait<=0)attend(b,u)
    }
    if (spec.attack !== 'heal' && (!raid || u.retiring <= 0)) {
      // Stagger idle scans over three simulation steps. Recheck the target
      // just before attacking, and react immediately to a changed order.
      const cached = marks.get(u)
      if (protect || preferred) {
        mark=protect || preferred
        marks.delete(u)
      } else if ((cached && (u.wait <= 0 || passage && 'site' in cached && cached.span !== undefined)) ||
          (g.tick / 2 + u.slot) % 3 === 0 || hero.orderTick + 2 >= g.tick) {
        const face = responding && 'site' in responding && responding.span !== undefined ? responding : undefined
        mark = select(b, u, active, advance || !!outside || !!engage, home ? HOME_RADIUS : holdPost ? 72 : post ? 255 : focus ? 125 : hold, recall, summons, wardens, face ?? assault ?? passage, campaign?.site)
        if (mark) marks.set(u, mark)
        else marks.delete(u)
      } else if (cached?.hp && !('formation' in cached && cached.away)) mark = cached
    }
    // After breaching the ring, clear the defenses of this objective.
    // The flag and a town's outer batteries can be several melee scans
    // apart. Keep named demolition targets and immediate threats first.
    let clearing=!!(mark && !outside && campaign?.defenses.includes(mark))
    const incidental=mark&&'site' in mark&&mark.span===undefined&&!preferred&&!clearing
    if ((!mark||incidental) && !outside && campaign && campaign.defenses.length &&
        (!segment || segment.post < 0) && !u.duty && spec.attack!=='heal' && (!raid || u.retiring<=0)) {
      const target=nearestDefense(b,campaign.defenses,u,s,spec.air||spec.attack==='shell',!spec.air&&spec.reach<100)
      if(target){mark=target;clearing=true}
    }
    const aim=mark && mark===preferred ? calledPoint : mark && 'site' in mark ? contact(mark,u) : mark
    const radius = mark && 'site' in mark ? (mark.span===undefined?buildingRadius(mark.kind):WALL_FACE) :
      mark && 'kind' in mark && mark.kind==='colossus' && b.event?.name==='giants' ? 20 : 0
    // An unsupported archer must enter the siege ring before shooting.
    // Otherwise the last ground unit can stand at maximum range forever.
    const siegeReach = Math.min(CAMP_RADIUS + spec.reach - 5, g.exposed[e] ? Infinity : SIEGE_RADIUS - 5)
    const intent = spec.major ? majorIntent(b,u,aim,recall,!!pin,advance) : undefined
    if(intent) {
      team.majorState.mode=intent.mode
      // A tank and a diving dragon must never lunge out of Hold to pursue
      // a unit that has stepped outside the defensive station.
      if(aim && (k==='tank'||k==='dragon') && !attacking && (hero.post||follow)) {
        const input=g.inputs[s]
        const leaving=follow&&hero.moving&&((aim.x-u.x)*input.dx+(aim.y-u.y)*input.dy)<-1
        if(leaving||!group.canPursue(aim,follow))intent.fire=false
        if(k==='tank')intent.short=true
      }
    }
    const range=intent?.short&&k==='tank'?114:spec.reach
    const close = mark
      ? dist2(u, aim!) <= (range + radius) ** 2
      : advance && !!g.camps[e] && team.sightedAt!==undefined &&
        !spec.air &&
        spec.attack !== 'heal' &&
        dist2(u, camp) < siegeReach ** 2 &&
        (spec.attack === 'shell' || !b.blocked(u, camp, s))
    let pursuing = false
    if (mark && !close && !pin && !u.duty && intent?.fire!==false) {
      const may =
        clearing || protect || mark===preferred || advance || (engage&&(!stationOrder||dist2(mark,stationOrder)<105**2)) ||
        mark===assault || !!(segment&&segment.mission!=='return'&&segment.post>=0&&mark===b.buildings[segment.post]) ||
        (segment && dist2(mark, segment) < 132 ** 2) ||
        (!segment && !recall && (home ? dist2(mark, home) <= HOME_RADIUS ** 2 : post ? dist2(mark,post)<(holdPost?72:255)**2 : group.canPursue(mark, follow)))
      if (may && segment?.mission!=='return') {
        pursuing = true
        tx = aim!.x
        ty = aim!.y
      }
    }
    if (close) {
      const pivot = k==='tank'?steerTank(u.dir,facing(u,aim??camp),dt):undefined
      const turning=!!pivot?.turning
      if(turning)u.dir=pivot!.dir
      if(turning && intent?.fire)team.majorState.mode='turn'
      if (u.wait <= 0 && !turning && intent?.fire!==false) {
        hurt(b, u, mark, aim ?? camp, intent?.short,!!assault && mark === assault)
      }
      const blocked = mark && (mark.x - u.x) * (tx - u.x) + (mark.y - u.y) * (ty - u.y) > 0
      if (intent?.fire!==false && segment?.mission!=='return' && (clearing || !recall || (blocked && !follow && !segment?.banner)) && !pin && !u.duty) {
        tx = u.x
        ty = u.y
      }
    }
    if (raid && !home && !spec.major && u.retiring > 0 && !recall && !pin && !u.duty && (advance||!hero.post&&!segment&&dist2(u,hero)<group.radius**2*.4)) {
      tx = u.x - dir * 115
      ty = u.y + Math.sign(u.row) * 65
    }
    if (spec.attack === 'heal' && advance) {
      const front=fronts[u.group]
      if (front) {
        tx = front.x - dir * 84
        ty = front.y + u.row * 3
      }
    }
    if(segment?.mission==='siege' && spec.job==='line' && !close&&!u.duty){
       const train=escorts[u.group]
       if(train && dist2(u,train)>92**2 && dist2(train,segment)>95**2){
         const angle=facing(train,segment)
         tx=train.x+Math.cos(angle)*56-Math.sin(angle)*((u.slot%5-2)*17)
         ty=train.y+Math.sin(angle)*56+Math.cos(angle)*((u.slot%5-2)*17)
       }
    }
    const rotation = intent?.move ?? (post?undefined:rotationGoal(b, u, advance, recall))
    if (rotation) {
      tx = rotation.x
      ty = rotation.y
    }
    if (pin && closeToLine && dist2(u, { x: tx, y: ty }) < 12 ** 2) {
      tx = u.x
      ty = u.y
    }
    if(!focus&&!advance&&!preferred&&!clearing&&!ford?.waiting(u)&&(hero.post||follow)){
      const ax=tx-original.x,ay=ty-original.y
      const keep=Math.max(16,group.radius-(follow?(group.moving?-10:11):mark?12:27))
      const factor=keep/Math.max(keep,Math.hypot(ax,ay))
      tx=original.x+ax*factor
      ty=original.y+ay*factor
    }
    // Don't follow a retreating raider past the flag. The outer ranks
    // screen the gate while the inner watch keeps the square contested.
    if(watch&&post&&dist2(post,watch)<205**2){
      const keep=dist2(post,watch)<104**2?98:183
      const scale=keep/Math.max(keep,Math.hypot(tx-watch.x,ty-watch.y))
      tx=watch.x+(tx-watch.x)*scale
      ty=watch.y+(ty-watch.y)*scale
    }
    // A formation offset on the wrong side can hold a soldier at the foot
    // of the wall even while the captain is standing in the courtyard.
    const rendezvous = passage && (threshold ?? (crossed ? hero : undefined))
    // Merely seeing a defender beyond the pursuit radius leaves the
    // soldier on station. Keep that station on the inside of the opening.
    const destination = rendezvous && ring && !pursuing && !close && !rotation && !inside(ring,{x:tx,y:ty})
      ? {x:rendezvous.x,y:rendezvous.y} : {x:tx,y:ty}
    const bank=riding&&overWater&&!spec.air&&!advance&&!mark?bankMeeting(u,hero):undefined
    if(bank)destination.x+=bank.x-hero.x
    if(riding&&!spec.air&&!mark&&!advance)b.constrain(destination,s)
    const stationGoal=spec.air||u.duty||advance?destination:station(bank??active,destination,b.freeze)
    const path = spec.air ? destination : waypoint(u,stationGoal,b.freeze,b.journey?.walking?.breaches)
    const onStation=close&&!rotation
    const route=mark&&'site' in mark&&!outside ? mark : bank??rendezvous??active
    const steer=spec.air||onStation?path:b.navigation.walk(u,path,s,route,!!campaign || !!passage || !!opening && !!assault)
    const goal = spec.air || onStation ? path : aroundAllies(u,steer,b,s,u.duty)
    const dx = goal.x - u.x, dy = goal.y - u.y
    const d = Math.hypot(dx, dy)
    // Recon travels fast on clear ground. Incoming hits break the sprint
    // long enough for pursuers and a second volley to matter.
    const clear = u.struckAt === undefined || g.tick - u.struckAt > 120
    // Independent captains force-march to their own siege or interception.
    // Follow, rally, garrison recalls and merchant escorts keep each unit's pace.
    const expedition = segment?.banner && segment.captain!==undefined && segment.mission!=='return'
    const march = relief ? 1.55 : segment?.scout ? 2.55 :
      s && !closeToLine && segment?.convoy!==undefined ? 3.2 :
      !closeToLine && (expedition || s && (segment?.banner || segment?.ironConvoy!==undefined&&!mark || post)) ? FORCED_MARCH : 1
    // Keep horse, foot and siege engines together on the long march.
    // Contact frees each soldier to fight at their usual speed.
    const column=clear&&!mark&&!closeToLine&&(u.group===3?invasion?.stage:
      u.group===counterGroup?counter?.phase:undefined)
    const speed=column==='march'||column==='battle'?
      (spec.attack==='ram'?154:144):
      column==='muster'?u.speed*FORCED_MARCH:u.speed*(clear?march:1)
    const topSpeed = speed * (spec.air ? 1 : travelFactor(u))
    const pace = topSpeed * ((u.slowedUntil??0)>g.tick?.82:1) * (d < 3 ? 0 : 1 / Math.max(u.duty?8:26, d))
    let vx = dx * pace,
      vy = dy * pace
    g.army.nearby(u, 26, (v, q) => {
      if (v === u || q < 0.01 || TYPES[v.kind].air !== spec.air) return
      const f = (26 / Math.sqrt(q) - 1) * (u.side!==v.side?7:u.duty&&!v.duty?2:v.duty&&!u.duty?13:7)
      vx += (u.x - v.x) * f
      vy += (u.y - v.y) * f
    })
    for (const h of g.fighters)
      if (h.hp && !spec.air) {
        const q = dist2(h, u),
          r = h.side === s ? 28 : 17
        if (q < r * r && q > 0) {
          const f = (r / Math.sqrt(q) - 1) * 10
          vx += (u.x - h.x) * f
          vy += (u.y - h.y) * f
        }
      }
    const scale = topSpeed / Math.max(topSpeed, Math.hypot(vx, vy))
    u.vx = vx * scale
    u.vy = vy * scale
    u.moving = u.vx * u.vx + u.vy * u.vy > 145
    if (!close && intent?.face!==undefined) {
      const offset=intent.face-u.dir,delta=Math.atan2(Math.sin(offset),Math.cos(offset))
      const dir=u.dir+clamp(delta,-.073,.073)
      u.dir=Math.atan2(Math.sin(dir),Math.cos(dir))
    } else if (!close && u.moving)u.dir=Math.atan2(dy,dx)
  }
}
