import { COLS, ROWS } from './vision'
import { keyVillage, town } from './map'
import { earnedRank, SKILLS } from './skillRules'
import { riderLimit } from './expedition'
import { siteOutput } from './siteYield'
import {tokens,recruits,spent,entitled} from './discoveries'
import {edgeOf,segmentHP,layout} from './rampart'
import { FULL_RECRUIT, productionCeiling, waveMax, type Recruitment } from './economy'
import { FIELD, REPLACEMENT_DELAY, reserveSize, SIDES, WAVE_PERIOD, type Vec } from './model'
import { baseLimit, FIRST_BATCH, FIRST_PERIOD, FIRST_REDUCED, GROWTH_SLOTS, FOUNDERS, OPENING, PREPARE_TICKS } from './muster'
import { validDisruption } from './disruption'
import { worldStage } from './calendar'
import { curseCap, outbreakLimit } from './raids'
import { threatSize } from './threat'
import {
  LEGENDS, LEGEND_COOLDOWN, DISCOVERIES, ACTIONS, QUEUES, MAJOR_ACTIONS, MISSIONS, SQUAD_NEWS, SQUAD_STATES,
  type Plot, type Evacuation, type TeamView,
  KINDS,FAMILIES,TYPES,RAID_STAGES,
  PATHS,
  family,
  REWARDS, BASH_STYLES, RENOWN_SOURCES, type Promotion,
  BEASTS,
  BUILDINGS,
  EVENTS,
  NOTICES,
  PRIZES,
  SITE_NAMES,
  WARNINGS,
  extraSlots,
  readPlan,
  type BasinView,
} from './content'

export const MAX_BUILDINGS = 160
export const MAX_PACKET = 60 * 1024
const number = (n: number, low = 0, high = 1e7) => Number.isFinite(n) && n >= low && n <= high
const integer = (n: number, lo: number, hi: number) => Number.isInteger(n) && number(n, lo, hi)
const point = (v: Vec) => v && number(v.x, -500, FIELD.width + 500) && number(v.y, -500, FIELD.height + 500)
const list = (v: unknown, max: number) => Array.isArray(v) && v.length <= max

function validLegacy(t: TeamView, tick: number) {
  const r = t.relic, c = t.legend
  if (r !== undefined) {
    return c === undefined && !!r && integer(r.since, 0, tick) &&
      (r.source === 'ruins' || r.source === 'battle') &&
      Array.isArray(r.choices) && r.choices.length === 2 && r.choices[0] !== r.choices[1] &&
      LEGENDS.includes(r.choices[0]) && LEGENDS.includes(r.choices[1])
  }
  if (c === undefined) return true
  return !!c && LEGENDS.includes(c.id) && point(c) && integer(c.since, 0, tick) &&
    (c.family === undefined || (c.cast > 0 && c.family === t.primary && FAMILIES.includes(c.family))) &&
    (c.cast === 0 ? c.ready === c.since : integer(c.cast, c.since, tick) && c.ready === c.cast + LEGEND_COOLDOWN)
}

function validPromotions(list: Promotion[], level: number, tick: number) {
  if (!Array.isArray(list) || list.length !== level) return false
  let previous = 0
  for (const entry of list) {
    if (!Array.isArray(entry) || entry.length !== 3 || !integer(entry[0], previous, tick) ||
        !integer(entry[1], 1, 1e7) || !RENOWN_SOURCES.some(key=>key===entry[2])) return false
    previous = entry[0]
  }
  return true
}

function validEvacuation(a: Evacuation | undefined, tick: number) {
  return a === undefined || (!!a && integer(a.start, 0, tick) &&
    (a.clear === undefined || integer(a.clear, a.start, tick)))
}

export function validSiteYields(v: BasinView, t: TeamView, n: number, tick: number) {
  if (t.siteYields === undefined) return true
  if (!t.siteYields || typeof t.siteYields !== 'object' || Array.isArray(t.siteYields)) return false
  const towns = v.frontier?.towns.length ?? 0
  for (const [key, row] of Object.entries(t.siteYields)) {
    const p = v.sites[+key], output = p && siteOutput(p.name)
    if (String(+key) !== key || !row || !output || !p.spent || (!row.refit && !row.work)) return false
    const { refit, work } = row
    if (refit !== undefined && (!refit || p.name !== 'smithy' || !integer(refit.at, 0, tick) ||
        !integer(refit.count, 0, riderLimit(t.muster?.entered ?? n)) ||
        (refit.already !== undefined && (refit.already !== true || refit.count !== 0)))) return false
    if (work === undefined) continue
    const coin = output.good === 'coins'
    if (!work || !v.journey || t !== v.teams[0] || p.owner !== 0 || work.raisedAt !== p.raisedAt ||
        !integer(work.updated, p.raisedAt ?? 0, tick) || !integer(work.worked, 0, output.period) ||
        (work.town !== undefined && (coin || !integer(work.town, 0, towns - 1))) ||
        (work.full !== undefined && (coin || work.full !== true || work.town !== undefined)) ||
        (work.last !== undefined && (!work.last || !integer(work.last.at, p.raisedAt ?? 0, work.updated) ||
          (coin ? work.last.town !== undefined : !integer(work.last.town!, 0, towns - 1))))) return false
  }
  return true
}

function validExpeditions(v: BasinView, n: number, tick: number) {
  const riders = [0, 0]
  let wagon = false, received = 0
  for (const p of v.sites) {
    if (!p || !validEvacuation(p.evacuation, tick) ||
        (p.evacuation && (p.owner === -1 || !town(p)))) return false
    if (p.name === 'wagon') wagon = true
    const r = p.rescue
    if (r === undefined) {
      if (p.name === 'wagon' && p.spent) return false
      continue
    }
    if (!r || !p.spent || p.name !== 'wagon' || !SIDES.includes(r.side) ||
      p.owner === -1 || !integer(r.at, 0, tick) || !integer(p.raisedAt!, r.at, tick) ||
      typeof r.fought !== 'boolean' || !list(r.riders, riderLimit(v.teams[r.side]?.muster?.entered ?? n)) ||
      !integer(r.nearby, 0, r.riders.length) || !r.riders.every(no => integer(no, 1, 1_000_000)) ||
      new Set(r.riders).size !== r.riders.length ||
      (r.veteran !== undefined && !r.riders.includes(r.veteran))) return false
    riders[r.side] += r.riders.length
    received |= 1 << r.side
  }
  for (const s of SIDES) {
    const t = v.teams[s]
    if (!t || !validSiteYields(v, t, n, tick) || t.rescues < riders[s] || !validEvacuation(t.evacuation, tick) ||
        t.household !== (received & (1 << s) ? 'wagon' : t.marketAt !== undefined ? 'market' : undefined) ||
        (t.marketAt !== undefined && (wagon || !integer(t.marketAt, 0, tick)))) return false
    const c = t.candidates
    if (c !== undefined && (!c || Array.isArray(c) || typeof c !== 'object' ||
        Object.entries(c).some(([i, a]) => {
          const p = v.sites[+i]
          return !p || String(+i) !== i || p.spent || (p.name !== 'wagon' && p.name !== 'smithy') ||
            !a || !integer(a.ready, 0, riderLimit(t.muster?.entered ?? n)) || !integer(a.nearby, 0, a.ready) ||
            (a.veteran !== undefined && (!a.ready || !integer(a.veteran, 1, 1_000_000)))
        }))) return false
    const q = t.supply?.detour
    if (q !== undefined && (!q || !integer(q.site, 0, 9) || !integer(q.at, 0, tick) ||
        q.at > t.supply.at || !integer(q.count, 1, Math.ceil(waveMax(n, true) / 2)) ||
        (q.at === t.supply.at && q.count > t.supply.sent - t.supply.forward) ||
        typeof q.recovery !== 'boolean' || !integer(q.seconds, 0, 120) ||
        (!keyVillage(v.sites[q.site]) && (q.recovery || v.sites[q.site].name !== 'outpost')))) return false
  }
  return true
}

function validSupply(r:Recruitment,n:number) {
  const lane=(v:unknown)=>v==='camp'||v==='rear'||v==='blocked'
  return !!r && integer(r.active,0,5) && integer(r.progress,0,FULL_RECRUIT-1) &&
    integer(r.produced,0,4*n) && integer(r.sent,0,waveMax(n,true)) &&
    integer(r.back,0,r.sent-r.forward) && integer(r.forward,0,Math.min(r.sent,Math.ceil(waveMax(n,true)/2))) &&
    integer(r.destination,r.forward?0:-1,r.forward?9:-1) && integer(r.at,0,72000) &&
    lane(r.rear) && lane(r.origin) && (r.change===null || (!!r.change &&
      integer(r.change.site,-2,9) && integer(r.change.at,0,72000) &&
      integer(r.change.from,0,5) && integer(r.change.to,0,5) && r.change.from!==r.change.to))
}
function validTarget(p:Plot,view:BasinView) {
  const key=p.action
  if(key==='gate')return integer(p.target,-1,view.sites.length-1)&&!!layout(p.target,0)
  if(key==='mend' || key==='restart' || key==='fort' || key==='castle') return integer(p.target,0,view.buildings.length-1)
  if(key==='sail' || key==='rally') return integer(p.target,0,view.sites.length-1)
  if(key==='cancelClaim'||key==='claim'||PRIZES.some(k=>k===key)) return integer(p.target,1,10000)
  return integer(p.target,-1,view.sites.length-1)
}

function validMuster(t: TeamView, tick: number) {
  const m = t.muster
  const base = baseLimit(t.era)
  const stock = reserveSize(OPENING) + Math.floor(productionCeiling(OPENING, tick) / FULL_RECRUIT)
  const seats = Math.floor(tick / (WAVE_PERIOD * 60)) * waveMax(OPENING, true)
  if (
    !m ||
    m.expanded !== undefined || !integer(m.entered, FOUNDERS, base) ||
    !integer(m.opened, 0, tick) ||
    !integer(m.paid, 0, Math.min(stock, seats)) ||
    !integer(m.losses, 0, m.entered + m.paid) ||
    !integer(m.eligible, 0, t.cap) ||
    !integer(m.recoverAt, 0, tick + REPLACEMENT_DELAY * 60) ||
    (m.recoverAt && m.recoverAt <= tick) ||
    (t.cap !== base && t.cap !== base + extraSlots(base)) ||
    !integer(m.staged, 0, Math.min(FIRST_BATCH, base - m.entered)) ||
    !integer(m.at, 0, tick) ||
    !integer(m.sent, 0, Math.min(FIRST_BATCH, m.entered - FOUNDERS)) ||
    !['camp', 'rear', 'blocked'].includes(m.origin) ||
    (m.blocked !== undefined && !['limit', 'danger', 'yard'].includes(m.blocked))
  )
    return false
  if (!m.at && (m.entered !== FOUNDERS || m.sent || m.blocked || m.origin !== 'camp')) return false
  if (!m.opened) return !m.staged && !m.at
  const elapsed = tick - m.opened
  if (m.entered - FOUNDERS + m.staged > Math.floor(elapsed / PREPARE_TICKS)) return false
  if (!m.at) return true
  const beats = (m.at - m.opened) / FIRST_PERIOD
  return (
    Number.isInteger(beats) &&
    beats > 0 &&
    m.entered - FOUNDERS - m.sent <= FIRST_BATCH * (beats - 1) &&
    (m.sent ? m.origin !== 'blocked' : !!m.blocked) &&
    (!m.blocked || (m.staged > 0 && m.sent < FIRST_BATCH)) &&
    (m.blocked !== 'yard' || m.sent === FIRST_REDUCED)
  )
}

function validBand(v: BasinView, tick: number) {
  const event = v.event
  if (!event) return !v.bites.length
  const now = tick / 60
  // An unfinished encounter can span several world stages. Its threat
  // band is locked at announcement, including after a late reconnect.
  const start = event.startedAt === undefined
    ? now - event.warning - (event.active ? event.duration : 0) + event.left - 1 / 30
    : event.startedAt / 60 - event.warning - 1 / 30
  if (event.stage > worldStage(now) || event.stage < worldStage(start)) return false
  return (
    !v.bites.length ||
    (event.active &&
      event.name === 'blood' &&
      v.bites.length <= 2 * curseCap(threatSize({ size: OPENING, growth: true }, event)))
  )
}

// Reconnect and live play use the same bounded, complete snapshots. Check
// enumerated values before any view uses a peer-provided index or name.
export function validBasin(v: BasinView, n: number, tick = 72000, growth = false) {
  if (v?.frontier !== undefined || v?.journey !== undefined) return false
  if (v?.worldSeed !== undefined && !integer(v.worldSeed, 0, 0xffffffff)) return false
  const cap = growth ? GROWTH_SLOTS : n + extraSlots(n)
  const worker = (index: number) => integer(index, -1, cap - 1)
  if (
    !v ||
    !n ||
    !list(v.teams, 2) ||
    v.teams.length !== 2 ||
    !list(v.sites, 12) ||
    v.sites.length !== 10 ||
    !list(v.buildings, MAX_BUILDINGS) ||
    !list(v.loot, 50) ||
    !list(v.creatures, 400) ||
    !list(v.zones, 64) ||
    !list(v.bites, 120) ||
    !integer(v.stage, 0, 3) ||
    typeof v.freeze !== 'boolean' ||
    (growth && (n !== OPENING || !validBand(v,tick))) ||
    !validExpeditions(v, n, tick)
  )
    return false
  if(v.wilderness!==undefined && (!list(v.wilderness,50)||v.wilderness.some(p=>
    !p || !integer(p.trained,0,4) || !integer(p.guards,0,16) || !integer(p.owner,-1,1) || !integer(p.claim,-1,1) ||
    !number(p.progress,0,1) || !integer(p.at,0,tick))))return false
  if (v.empire !== undefined) {
    const e = v.empire
    if (!growth || !e || !integer(e.holds, 0, v.sites.length) || !integer(e.towns, 0, e.holds)) return false
    const r = e.raid
    if (r !== undefined && (!r || !integer(r.source, 0, v.sites.length - 1) ||
      !integer(r.target, -1, v.sites.length - 1) || r.source === r.target ||
      !RAID_STAGES.includes(r.stage) || !integer(r.count, 0, cap) || !integer(r.since, 0, tick))) return false
  }
  if(v.record!==undefined){
    if(!list(v.record,2)||v.record.length!==2)return false
    for(const r of v.record){
      if(!r || !integer(r.losses,0,72000) || (r.empty!==undefined && !integer(r.empty,0,72000)))return false
      const p=r.breach, q=r.setback
      if(p!==undefined && (!p || !integer(p.at,0,72000) || !integer(p.ground,0,cap) || !integer(p.attackers,0,cap) || !integer(p.posts,0,2)))return false
      if(q!==undefined && (!q || !integer(q.at,0,72000) || !integer(q.site,-2,9) || !integer(q.from,1,5) || !integer(q.to,0,q.from-1)))return false
    }
  }
  for (const t of v.teams) {
    if (
      !t ||
      t.crown !== undefined ||
      !readPlan(t.plan) ||
      (t.policy !== undefined && !integer(t.policy,0,2)) ||
      (t.gear !== undefined && !integer(t.gear,0,2)) ||
      (t.alarmUntil !== undefined && !integer(t.alarmUntil,0,tick+480)) ||
      (t.returningAt !== undefined && !integer(t.returningAt,0,tick+240)) ||
      (t.returnReady !== undefined && !integer(t.returnReady,0,tick+5400)) ||
      !validLegacy(t, tick) ||
      !integer(t.era, 0, 3) ||
      !integer(t.phase, 0, 3) ||
      t.adventurer !== undefined || !integer(t.mastery, 0, 3) || !integer(t.rageUntil,0,72500) ||
      !integer(t.renown,0,1e7) || earnedRank(t.renown)!==t.mastery || !integer(t.horn,0,100) ||
      (t.bashStyle !== undefined && (t.mastery < 2 || !BASH_STYLES.includes(t.bashStyle))) ||
      (t.styleAt !== undefined && !integer(t.styleAt, 0, tick + SKILLS.styleRest * 60)) ||
      (t.rallyStrike !== undefined && (t.mastery < 3 || !integer(t.rallyStrike, tick + 1, tick + SKILLS.hornDuration * 60))) ||
      (t.riposte !== undefined && (t.mastery < 1 || !integer(t.riposte, tick + 1, tick + SKILLS.riposteTime * 60))) ||
      (t.promotions !== undefined && !validPromotions(t.promotions, t.mastery, tick)) ||
      (t.explored !== undefined && (typeof t.explored !== 'string' || t.explored.length > Math.ceil(COLS*ROWS/6) || !/^[A-Za-z0-9_-]+$/.test(t.explored))) ||
      (t.fires !== undefined && !integer(t.fires,0,32767)) ||
      (t.surveyed !== undefined && !integer(t.surveyed, 0, 1023)) ||
      (t.sightedAt !== undefined && !integer(t.sightedAt, 0, tick)) ||
      !integer(t.cap, n, cap) ||
      (growth ? !validMuster(t,tick) : t.muster !== undefined) ||
      !validDisruption(v, v.teams.indexOf(t), n, tick) ||
      !integer(t.rally, -1, 9) ||
      !integer(t.editing,-1,v.buildings.length-1) ||
      !integer(t.waveSite,-1,9) ||
      !integer(t.ground,0,cap) ||
      !worker(t.crew) ||
      (t.chosenAt !== undefined && (!t.phase || !integer(t.chosenAt, 0, tick))) ||
      t.commitAt !== 0 || t.pending !== undefined ||
      !t.maintenance || typeof t.maintenance.available!=='boolean' || typeof t.maintenance.auto!=='boolean' || typeof t.maintenance.improve!=='boolean' ||
      typeof t.maintenance.paused!=='boolean' || !t.maintenance.queue ||
      typeof t.maintenance.queue!=='object'||Array.isArray(t.maintenance.queue)||
      Object.entries(t.maintenance.queue).some(([k,value])=>!integer(+k,0,v.buildings.length-1) ||
        String(+k)!==k || !value || !QUEUES.includes(value) || v.buildings[+k]?.owner!==v.teams.indexOf(t) ||
        !!v.buildings[+k].vacant) ||
      (t.maintenance.blocked!==undefined&&(!t.maintenance.blocked ||
        typeof t.maintenance.blocked!=='object' || Array.isArray(t.maintenance.blocked)||
        Object.entries(t.maintenance.blocked).some(([k,val])=>!integer(+k,0,65)||String(+k)!==k||
          val===undefined||!number(val,.1,12)))) ||
      (t.maintenance.recovery!==undefined&&(!t.maintenance.recovery ||
        typeof t.maintenance.recovery!=='object'||Array.isArray(t.maintenance.recovery)||
        Object.keys(t.maintenance.recovery).length>50||
        Object.entries(t.maintenance.recovery).some(([k,m])=>!integer(+k,1,10000)||String(+k)!==k||
          m===undefined||!integer(m,0,3)))) ||
      !integer(t.advanceAt,0,72000) ||
      typeof t.available !== 'boolean' ||
      (t.onlyHelper !== undefined && !KINDS.includes(t.onlyHelper)) ||
      typeof t.native !== 'boolean' ||
      !validSupply(t.supply,n) ||
      (t.primary !== null && (!FAMILIES.includes(t.primary) || t.era < 1)) ||
      (t.path !== null && (!PATHS.includes(t.path) || family(t.path) !== t.primary || t.era < 2 || t.phase < 1)) ||
      (t.secondary !== null && (!FAMILIES.includes(t.secondary) || t.secondary === t.primary || t.era < 3 || t.phase < 2)) ||
      (t.phase >= 1) !== !!t.primary || (t.phase >= 2) !== !!t.path || (t.phase === 3) !== !!t.secondary ||
      (t.completion !== null && (!t.completion || !BUILDINGS.includes(t.completion.kind) ||
        (t.completion.site!==undefined&&!integer(t.completion.site,-1,9)) ||
        (t.completion.span!==undefined&&(!integer(t.completion.span,0,24)||
          !['gate','wall'].includes(t.completion.kind))) ||
        typeof t.completion.repair !== 'boolean' || !integer(t.completion.at,0,72000))) ||
      (t.aftermath!==undefined && (!t.aftermath || !EVENTS.includes(t.aftermath.name) ||
        !integer(t.aftermath.at,0,tick) || !integer(t.aftermath.shelters,0,2047) ||
        !integer(t.aftermath.outages,0,72000) || !integer(t.aftermath.saved,0,72000) ||
        !integer(t.aftermath.turned,0,2*outbreakLimit(growth ? 250 : n)) ||
        (t.aftermath.giants!==undefined && (t.aftermath.name!=='giants'||!integer(t.aftermath.giants,0,2))) ||
        (t.aftermath.cleared!==undefined && (t.aftermath.name!=='giants'||typeof t.aftermath.cleared!=='boolean')) ||
        v.sites.some((p,i)=>!!(t.aftermath!.shelters & (2 << i)) && !town(p)) ||
        (t.aftermath.name!=='blood' && !!(t.aftermath.saved||t.aftermath.turned)))) ||
      typeof t.escort !== 'boolean' ||
      typeof t.regrouping !== 'boolean' ||
      !t.signals || !integer(t.signals.recent,0,cap*2) || !integer(t.signals.losses,0,cap*2) ||
      !integer(t.signals.warned,-1,72000) || !integer(t.signals.critical,-1,72000) ||
      !integer(t.signals.risk,-1,v.buildings.length-1) || !integer(t.signals.attack,-1,72000) ||
      (t.gain !== null && (typeof t.gain !== 'string' || !Object.hasOwn(REWARDS, t.gain))) ||
      !worker(t.assetSlot) ||
      !t.research||!integer(t.research.used,0,(1<<DISCOVERIES.length)-1)||
      !integer(t.research.blood,0,80)||!integer(t.research.until,0,72600)||!integer(t.research.when,0,72000)||
      (t.research.last!==null&&(!DISCOVERIES.includes(t.research.last)||!spent(t,t.research.last)))||
      (t.research.loaded!==null&&(!DISCOVERIES.includes(t.research.loaded)||
        !spent(t,t.research.loaded)||tokens[t.research.loaded]!==t.asset||
        !!recruits[t.research.loaded] !== (t.assetSlot>=0)))||
      !worker(t.major) || !t.majorState || !MAJOR_ACTIONS.includes(t.majorState.mode) ||
      (t.majorState.strike!==undefined && (!t.majorState.strike || !point(t.majorState.strike.from) ||
        !point(t.majorState.strike.to) || !number(t.majorState.strike.radius,1,200)))||
      !integer(t.majorState.deployed,-1,72000) || !integer(t.majorState.impact,-1,72000) ||
      !integer(t.majorState.openUntil,-1,72900) ||
      !t.aid|| !integer(t.aid.post,-1,v.buildings.length-1)||!integer(t.aid.wait,0,8)||
      !integer(t.aid.interrupt,-1,72000)||!number(t.aid.restored)||
      !worker(t.captain) ||
      !integer(t.captainSerial,0,1e6) || (t.captain<0)!==(t.captainSerial===0) ||
      !integer(t.exploits, -1, 1e6) ||
      !integer(t.pinned, 0, cap) ||
      ![
        t.gainAt,
        t.captainKills,
        t.captainRescues,
        t.captainStands,
        t.points,
        t.renown,
        t.horn,
        t.ward,
        t.ferry,
        t.noteAt,
        t.captures,
        t.parries,
        t.rescues,
        t.first,
        t.firstBow,
      ].every((x) => number(x)) ||
      (t.asset !== null && !PRIZES.includes(t.asset)) ||
      (t.note !== null && !NOTICES.includes(t.note)) ||
      (t.action !== null && !ACTIONS.includes(t.action)) ||
      (t.pin !== null && !point(t.pin)) ||
      !list(t.squads,3) || t.squads.length!==3 ||
      !t.squads.every(q=>q===null||(point(q)&&q.banner===undefined&&point(q.center)&&
        (q.scout===undefined||q.scout===true)&&q.seal===undefined&&
        MISSIONS.includes(q.mission)&&SQUAD_STATES.includes(q.state)&&
        integer(q.site,-1,9)&&integer(q.post,-1,v.buildings.length-1)&&
        (q.landingTarget===undefined||integer(q.landingTarget,-1,v.buildings.length-1))&&
        (q.landingSerial===undefined||integer(q.landingSerial,1,1_000_000))&&
        (q.postSerial===undefined||integer(q.postSerial,1,1_000_000))&&
        integer(q.start,1,cap)&&integer(q.left,1,q.start)&&integer(q.ordered,0,72000)&&integer(q.changed,0,72000))) ||
      !integer(t.sailing,0,3) || (t.sailing>0&& !t.squads[t.sailing-1]) ||
      (t.squadNews!==null&&(!t.squadNews||!integer(t.squadNews.id,1,3)||!integer(t.squadNews.at,0,72000)||
        !SQUAD_NEWS.includes(t.squadNews.event)||
        (t.squadNews.event==='sacked' && !BUILDINGS.includes(t.squadNews.building!))||(t.squadNews.event==='raided'&&
          (!integer(t.squadNews.from!,1,5)||!integer(t.squadNews.to!,0,4))))) ||
      (t.focus !== null &&
        (!point(t.focus) ||
          !ACTIONS.includes(t.focus.action) ||
          (t.focus.replaces!==undefined && (!integer(t.focus.replaces,0,v.buildings.length-1)|| t.focus.replaces!==t.editing)) ||
          !validTarget(t.focus,v) ||
          (t.focus.blocked !== undefined && !['full', 'noCrew', 'occupied', 'unsafe', 'repairFirst'].includes(t.focus.blocked))))
    )
      return false
  }
  if (
    v.event !== null &&
    (!v.event ||
      !EVENTS.includes(v.event.name) ||
      !integer(v.event.serial,1,80) ||
      (v.event.giantCredit!==undefined && (v.event.name!=='giants' || !integer(v.event.giantCredit,0,3))) ||
      !integer(v.event.stage,0,3) ||
      !number(v.event.warning,0,180) ||
      !integer(v.event.duration,1,90) ||
      !list(v.event.points,v.event.name==='blood'?4:v.event.name==='invasion'?8:v.event.name==='migration'?6:2) || !v.event.points.every(point) ||
      (v.event.startedAt !== undefined && (!v.event.active || !integer(v.event.startedAt,0,tick))) ||
      (v.event.remaining !== undefined && (!v.event.active || !integer(v.event.remaining,0,300))) ||
      (v.event.hold !== undefined && (!v.event.active || !['storm','eruption','merchant'].includes(v.event.name) ||
        !list(v.event.hold,2) || v.event.hold.length !== v.event.points.length || !v.event.hold.every(n => number(n,0,1)))) ||
      v.event.storm!==undefined||
      !number(v.event.left,0,v.event.active?v.event.duration:v.event.warning) ||
      typeof v.event.active !== 'boolean' ||
      !integer(v.event.route, 0, 1))
  )
    return false
  const perimeter=new Set<number>()
  const owners=new Map<number,number>()
  for(const p of v.buildings) if(p?.span!==undefined && !p.vacant){
    const e=edgeOf(p)
    if(!e || !integer(p.span,0,24) || p.x!==e.x || p.y!==e.y || p.kind!==(e.gate?'gate':'wall') ||
      !integer(p.tier!,0,3) || p.max!==segmentHP(e.gate,p.tier!))return false
    const key=((p.site+1)*2+(p.site<0?p.owner:0))*32+p.span
    if(perimeter.has(key))return false
    perimeter.add(key)
    owners.set(key,p.owner)
  }
  for(const [key,owner] of owners)if(owners.get(key-key%32)!==owner)return false
  return (
    v.sites.every(
      (p) =>
        point(p) &&
        typeof p.contested === 'boolean' &&
        typeof p.spent === 'boolean' &&
        (p.guarded === undefined || typeof p.guarded === 'boolean') &&
        (p.inside === undefined || (list(p.inside,2) && p.inside.length === 2 && p.inside.every((n)=>integer(n,0,cap)))) &&
        (p.raisedAt === undefined || integer(p.raisedAt,0,72000)) &&
        (p.prosperity === undefined || integer(p.prosperity,0,1000)) &&
        SITE_NAMES.includes(p.name) &&
        integer(p.owner, -1, 1) &&
        integer(p.raising, -1, 1) &&
        number(p.progress, 0, 1),
    ) &&
    v.buildings.every(
      (p) =>
        point(p) &&
        SIDES.includes(p.owner) &&
        BUILDINGS.includes(p.kind) &&
        (p.serial===undefined||integer(p.serial,1,1_000_000)) &&
        (p.vacant===undefined || (p.vacant===true && p.hp===0 && p.worker===-1 && !p.upgrade)) &&
        (p.beds===undefined || (!!p.beds&&integer(p.beds.regular,0,5)&&typeof p.beds.major==='boolean'&&typeof p.beds.closed==='boolean'))&&
        (p.stalled === undefined || typeof p.stalled === 'boolean') &&
        integer(p.site, -1, 9) &&
        number(p.hp) &&
        number(p.max, 1) &&
        p.hp <= p.max &&
        (p.scar === undefined || p.scar===true) &&
        (p.districtRepair===undefined || (p.districtRepair===true && p.span!==undefined && p.site>=0)) &&
        (p.clear === undefined || number(p.clear, 0, 12)) &&
        (p.outage === undefined || number(p.outage, 0, 20)) &&
        (p.work === undefined || number(p.work, 0, 1)) &&
        number(p.progress, 0, 1) &&
        number(p.down) &&
        worker(p.worker) &&
        (p.upgrade === null || BUILDINGS.includes(p.upgrade)),
    ) &&
    v.loot.every(
      (p) =>
        point(p) &&
        integer(p.owner, -1, 1) &&
        number(p.expires) &&
        PRIZES.includes(p.kind) &&
        (p.offer===undefined|| (!!p.offer && DISCOVERIES.includes(p.offer.kind)&&tokens[p.offer.kind]===p.kind &&
          integer(p.offer.until,1,75000)&&integer(p.offer.eligible,1,3)&&
          (p.offer.studying===undefined||(p.offer.studying===true&&p.owner>=0&&entitled(p.offer,p.owner as 0|1))))) &&
        worker(p.worker) &&
        number(p.progress, 0, 1) &&
        integer(p.id, 1, 10000),
    ) &&
    v.creatures.every(
      (m) =>
        point(m) &&
        number(m.hp) &&
        number(m.max, 1) &&
        m.hp <= m.max &&
        BEASTS.includes(m.kind) &&
        number(m.hit) &&
        number(m.dir, -4, 4) &&
        (m.openUntil===undefined || (m.kind==='colossus' && v.event?.name==='giants' && v.event.active && integer(m.openUntil,0,72105))) &&
        (m.jointUntil===undefined || (m.kind==='colossus' && v.event?.name==='giants' && v.event.active && integer(m.jointUntil,0,72180))) &&
        integer(m.mark, -1, v.buildings.length - 1) &&
        integer(m.id, 1, 100000),
    ) &&
    v.zones.every(
      (z) =>
        point(z) &&
        point({ x: z.tx, y: z.ty }) &&
        integer(z.owner, -1, 1) &&
        z.captain === undefined &&
        (z.brake===undefined || (z.kind==='dive' && typeof z.brake==='boolean')) &&
        (z.player===undefined || (z.player===true && z.owner!==-1 && z.source>=0 && !!z.trail && KINDS.includes(z.trail) &&
          !TYPES[z.trail].air && TYPES[z.trail].attack===z.kind && ['charge','shell','spell','slam'].includes(z.kind))) &&
        WARNINGS.includes(z.kind) && (z.trail===undefined || KINDS.includes(z.trail)) &&
        number(z.radius, 0, 420) &&
        number(z.left) &&
        number(z.total, 0.001, 60) &&
        integer(z.source, -100002, cap - 1),
    ) &&
    v.bites.every(
      (q) =>
        q && SIDES.includes(q.side) && integer(q.slot, 0, cap - 1) && number(q.left) && integer(q.by, 1, 100000),
    )
  )
}
