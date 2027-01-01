import type { Infantry } from './army'
import type { Basin } from './basin'
import { TYPES, type Destination, type Dispatch, type Mob, type Structure, type TeamView } from './content'
import { CAMPS, dist2, foe, type Fighter, type Frame, type Side, type Unit, type Vec } from './model'
import { center, commandsUnit, destination, friendlyPost, inSquad, living, membersOf, townDestination } from './selection'
import { hasCamp } from './map'
import { enemyHeroes, enemyKingdom, enemySummons, enemyTroops, isSummon } from './kingdomCombat'
import { cityHostiles, hostileGuard } from './cityWatch'
import { cityRelation, independentCity } from './cityStates'
import { visibility } from './vision'

// Call whole banners once per command. A detachment marching across the
// valley keeps its destination even if one straggler passes the commander.
export const CALL_RADIUS = 440
export function canCall(h: Vec, q: Dispatch) {
  return dist2(h,q.center) <= CALL_RADIUS**2 ||
    (q.state === 'garrison' && dist2(h,q) <= CALL_RADIUS**2)
}

// Field orders can pull a sentry off the gate or interrupt a shift at a
// workshop. Leave the commander and dedicated machine crews at their posts.
function selectable(u: Unit, slot: number, t: TeamView) {
  return u.hp > 0 && u.kind && !TYPES[u.kind].major && slot !== t.crew && slot !== t.assetSlot
}

export function fieldRoster(f: Frame, s: Side) {
  const slots: number[] = []
  const j = f.basin?.journey
  const keepers = !s && j?.stewards ? j.banners?.posts.map(p => p.captainSlot)
    .filter(i => i !== undefined && j.banners?.homeSlots?.includes(i)) : undefined
  f.armies[s].forEach((u, i) => {
    if (selectable(u, i, f.basin!.teams[s]) && !keepers?.includes(i) && (!j?.company||s||j.company.includes(i))) slots.push(i)
  })
  return slots
}

// Resolve on the player's projected frame. Unknown ground is a valid
// destination, but shouldn't magnetize the cursor onto an undiscovered flag.
export function fieldGoal(f: Frame, s: Side, at: Vec): Destination {
  const h = f.heroes[s], v = f.basin!, e = foe(s)
  if (h.hp && dist2(at, h) < 35 ** 2)
    return { x: h.x, y: h.y, mission: 'return', site: -1, post: -1 }
  const market = v.frontier?.towns.find(t=>t.wild>=0 && dist2(t,at)<118**2 && visibility(f,s,t))
  const rival = !s && v.journey?.realms?.mode === 'war' ? v.journey.realms : undefined
  const enemyCity=(id:number)=>!s&&cityRelation(v.frontier?.towns[id],v.journey?.realms?.captain??0)?.state==='war'
  if(market)return townDestination(v,s,market)
  const threats = [f.heroes[e], ...f.armies[e], ...v.creatures.filter(m=>m.cityGuard===undefined||enemyCity(m.cityGuard))]
  if (rival && f.partner) {
    threats.push(f.partner)
    for (const slot of v.journey!.partnerCompany ?? []) threats.push(f.armies[s][slot])
    for (const m of v.journey!.afterlife?.allies ?? []) if (m.undead.captain === foe(rival.captain)) threats.push(m)
  }
  const goal = destination(v, s, h, threats, at, false, p => !!visibility(f, s, p))
  // A company holds the ruins after a successful assault. The older
  // commerce raid has a different purpose and automatically goes home.
  if (goal.mission === 'raid') goal.mission = 'siege'
  return goal
}

type Threat = Infantry | Fighter | Mob
export const pursuit = new WeakMap<Vec, Threat | Structure>()

// A clicked opponent can run. Break pursuit at the last known position
// instead of following it through fog or chasing a replacement soldier.
export function followContact(b: Basin, s: Side, q: Vec) {
  const target = pursuit.get(q)
  if (!target) return
  if (!target.hp || 'formation' in target && target.away || !b.survey[s].live(target) ||
      'cityGuard' in target && target.cityGuard!==undefined&&!hostileGuard(b,target,s)) {
    pursuit.delete(q)
    return !target.hp
  }
  if('site' in target){
    const index=b.buildings.indexOf(target)
    if(index<0||target.vacant||friendlyPost(b,s,index))pursuit.delete(q)
  }else{
    q.x = target.x
    q.y = target.y
  }
}

export type FieldGoal=Destination & {searching?:true; defendTown?:number; reliefTown?:number; reclaimTown?:number}
// The player explicitly asks to hold terrain on the map. A quick response,
// a search and the pursuit of a moving target each have a finish line.
export function temporaryGoal(q:FieldGoal,b:Basin){
  return !!q.searching||q.reliefTown!==undefined||q.reclaimTown!==undefined||
    (q.mission==='attack'&&q.site<0&&q.post<0&&(!hasCamp(b,1)||dist2(q,CAMPS[1])>1))
}
export function sendFieldOrder(b: Basin, s: Side, slots: number[], goal: FieldGoal, summons?:number[]) {
  const t = b.teams[s], units = b.units(s), h = b.game.heroes[s], tick = b.game.tick
  const flag=goal.site<0&&goal.post<0&&(goal.mission==='attack'||goal.mission==='guard')?
    b.frontier?.towns.find(t=>t.wild>=0&&dist2(t,goal)<1):undefined
  // A co-ruler may have settled the claim or declared war while this
  // instruction was in flight. Keep the previous order until reviewed.
  if(!s&&independentCity(flag)&&townDestination(b,s,flag).mission!==goal.mission)
    return 'blocked' as const
  if(!s&&b.realms&&goal.mission!=='return'&&b.realms.otherObjective(goal)&&
      (b.game.kingdoms==='peace' ? goal.mission!=='guard' : goal.mission==='guard'))
    return 'blocked' as const
  if(goal.searching){
    const search=b.journey?.conquest?.search
    if(s!==0||!search||t.sightedAt!==undefined||dist2(goal,search)>1)return 'blocked' as const
  }
  const requested = new Set(slots)
  const defend=goal.defendTown??goal.reliefTown
  const j=b.journey, army=j?.banners, war=j?.conquest
  let reliefTown:number|undefined
  if(defend!==undefined){
    const attack=war?.invasion
    const site=b.frontier?.towns[defend]
    const town=defend===-1?CAMPS[0]:site
    const invasion=attack?.town===defend&&['muster','march','battle'].includes(attack.stage)
    if(s||!army||(defend===-1&&b.realms)||(goal.defendTown!==undefined&&((b.game.partner?army.view?.active:army.active)||!invasion))||
      (!invasion&&!war?.fronts.some(a=>a.town===defend))||!town||(site&&(site.owner!==0||!!b.realms&&!b.realms.held(site)))||
      goal.mission!=='guard'||dist2(town,goal)>1)return 'blocked' as const
    if(army.standingOrders){
      // Borrow the reserves for this emergency without changing the
      // player's choice to travel with their party or their field army.
      reliefTown=defend
      if(goal.defendTown!==undefined)for(const i of army.reserves())requested.add(i)
    }else{
      if(goal.defendTown===undefined)return 'blocked' as const
      army.order({action:'call'})
      const watch=new Set(army.homeSlots)
      for(const p of army.posts)for(const i of p.slots)if(!watch.has(i))requested.add(i)
    }
  }
  if(goal.reclaimTown!==undefined){
    const town=b.frontier?.towns[goal.reclaimTown]
    if(s||!army?.standingOrders||!town||dist2(town,goal)>1||!war?.lost.some(q=>q.town===town.id)||
      b.game.kingdoms==='peace'&&b.realms?.owner(town)!==undefined)return 'blocked' as const
  }
  const temporary=!s&&army?.standingOrders&&(reliefTown!==undefined||temporaryGoal(goal,b))
  // A town captain can be recalled or summoned with everyone. A box
  // selection across their town must not silently interrupt their work.
  const chosen = units.filter(u => requested.has(u.slot) && commandsUnit(b,u) && !u.away && selectable(u, u.slot, t) &&
    (!temporary||(!u.duty&&!u.captive&&!u.recovering)) &&
    (s || goal.mission === 'return' || t.squads[u.group-1]?.captain===u.slot || !b.journey?.banners?.captainHome(u)))
  const raised=!s&&army?j!.unliving.selected(summons):[]
  if (!chosen.length&&!raised.length) return 'empty' as const

  // Reuse a banner at this destination, or the first whole company in
  // the selection. Splitting off a few troops needs an unused banner.
  const sources = new Set(chosen.map(u => u.group).filter(Boolean))
  const matching = t.squads.findIndex(q => q?.banner && q.captain===undefined && q.reliefTown===reliefTown && q.searching===goal.searching &&
    q.reclaimTown===goal.reclaimTown && q.mission===goal.mission && q.site === goal.site && q.post === goal.post &&
    dist2(q, goal) < 36 ** 2)
  let id = 0
  if (chosen.length && goal.mission !== 'return') {
    const selected = new Set(chosen)
    const whole = [...sources].find(i => !units.some(u =>
      inSquad(b,u,i) && !selected.has(u) && living(u, h)))
    id = matching >= 0 ? matching + 1 : whole ?? t.squads.indexOf(null) + 1
    if (!id) return 'full' as const
  }

  // A summons has no slot and consumes no squad banner. Wait until any
  // ordinary squad is admitted so that a rejected mixed order is atomic.
  // A guard crossing a town flag must not turn a siege into a pursuit.
  const target=goal.mission==='attack'&&goal.site<0&&goal.post<0&&dist2(goal,CAMPS[foe(s)])>1&&!flag?
    [...enemyHeroes(b,h),...enemyTroops(b,h),...b.creatures,...cityHostiles(b,s),...enemySummons(b,s,b.game.seatId)].find(u=>u.hp&&dist2(u,goal)<1):undefined
  if(raised.length){
    // A friendly tower can be guarded at a point away from its centre.
    // Keep its identity so a change of allegiance also recalls the dead.
    const post = {x:goal.x, y:goal.y, ...(b.realms && goal.post>=0 ? {post:goal.post} : {}),
      ...(b.realms && goal.site>=0 ? {site:goal.site} : {})}
    const attack=goal.mission==='attack'||goal.mission==='siege'
    const structure=b.buildings[goal.post]
    if(attack&&structure?.hp&&!structure.vacant&&!friendlyPost(b,s,goal.post)&&dist2(structure,goal)<200**2)pursuit.set(post,structure)
    else if(target&&('side' in target||!target.militia?.friendly))pursuit.set(post,target)
    for(const m of raised)m.undead.command=goal.mission==='return'?{order:'follow'}:{order:attack?'charge':'hold',post}
  }
  for (const u of chosen) {
    if(temporary)army!.borrow(u)
    else if(!s){
      if(id)army?.callSelected(u)
      army?.tactics.forget(u)
    }
    if (u.duty) b.land.releaseSoldier(u)
    if (u.recovering) b.recovery.release(u)
    u.guard = false
    u.rotation = undefined
    u.group = id
  }
  // The player can issue another order while time is still stopped.
  // Update the real dispatches immediately, including partial transfers.
  for (const i of sources) {
    if (t.sailing === i) t.sailing = t.ferry = 0
    if (i === id) continue
    const q = t.squads[i - 1]
    const rest = membersOf(b, s, i)
    if (!rest.length || !q) {
      t.squads[i - 1] = null
      for (const u of units) if (inSquad(b, u, i)) u.group = 0
    } else {
      q.left = q.start = rest.length
      q.center = center(rest, h)
    }
  }
  if (!id) return 0

  const group = membersOf(b, s, id)
  const old = t.squads[id - 1]
  const q: Dispatch = {
    ...goal, postSerial: b.buildings[goal.post]?.serial,
    banner: matching >= 0 ? old!.banner : {},
    start: group.length, left: group.length, center: center(group, h),
    state: matching >= 0 ? old!.state : 'march', changed: tick, ordered: tick,
  }
  if(reliefTown!==undefined){
    q.reliefTown=reliefTown
    b.journey!.banners!.mobilize(chosen)
  }
  if(target)pursuit.set(q,target)
  t.squads[id - 1] = q
  if(s===0&&!temporary)j?.patrol?.order(q,id)
  t.squadNews = { id, event: 'ordered', at: tick }
  return id
}

// One living bearer anchors the storm. Chain through nearby bodies in
// order of distance, sharing ordinary kill credit with the bearer.
export function stormBanner(b: Basin, s: Side, q: Dispatch, bearer?: Infantry) {
  const banner = q.banner!, tick = b.game.tick
  if (!bearer) {
    delete banner.planted
    return
  }
  banner.planted ??= tick
  if (tick % 12 || (banner.strike && tick - banner.strike.at < 144)) return
  const e = foe(s), targets: Threat[] = []
  const consider = (u: Threat) => {
    if (u.hp && dist2(q, u) < 245 ** 2 && b.survey[s].live(u)) targets.push(u)
  }
  consider(b.game.heroes[e])
  b.game.army.nearby(q, 245, consider, e)
  const rival = enemyKingdom(b, bearer)
  if (rival !== undefined) {
    consider(b.game.captain(rival))
    b.game.army.nearby(q, 245, u => { if (u.captain === rival) consider(u) }, s)
  }
  for (const m of b.targets.at(q, 245, b.creatures)) consider(m)
  for (const m of cityHostiles(b,s,bearer.captain)) consider(m)
  for (const m of enemySummons(b,s,bearer.captain)) consider(m)
  if (!targets.length) return

  const chain: Vec[] = [], origin = rival === undefined ? { x: q.x, y: q.y, side: s } : bearer
  for (let i = 0; targets.length && i < Math.min(8, 3 + q.left); i++) {
    const from = chain.at(-1) ?? origin
    const u = targets.reduce((a, c) => dist2(a, from) < dist2(c, from) ? a : c)
    targets.splice(targets.indexOf(u), 1)
    chain.push({ x: u.x, y: u.y })
    if ('formation' in u) {
      if (b.fight.hurt(u, 52, origin)) bearer.merit++
    } else if ('id' in u) {
      if (isSummon(u)) b.journey!.unliving.damage(u,108,bearer)
      else if (b.wild.damage(u, 108, s, true, false, bearer, false)) bearer.merit += 2
    } else {
      b.game.hitHero(u, origin, 84, 12, 'special')
      if (!u.hp && !u.back) b.gain(s, bearer, false)
    }
  }
  banner.strike = { at: tick, chain }
  b.game.emit('siege', s, q)
}
