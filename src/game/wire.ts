import { configureWorld, atlas } from './atlas'
import { isLineage } from './lineage'
import { SKILLS } from './skillRules'
import { validProgress } from './heroGrowth'
import { maxHealth, maxStamina } from './vitals'
import {
  BORDERLANDS_FIELD,
  CLASSIC_FIELD,
  FIELD,
  validArmy,
  CAMP_HP,
  ORDERS,
  SIDES,
  WAVE_PERIOD,
  clamp,
  reserveSize,
  type Fighter,
  type Side,
  type Frame,
  type Input,
  type Pair,
  type Summary,
  type Unit,
} from './model'
import { validReleases } from './releases'
import { PROTOCOL, validAck } from './delivery'
import type { Battle } from './battle'
import { seniority } from './doctrine'
import { reserved } from './selection'
import { validReplacements } from './recruitExchange'
import { validFlag } from './flagDesign'
import { recordPositions } from './reviewPositions'
import { ARMY_DURATION, MISSIONS, BASH_STYLES, LEGENDS, DISCOVERIES, WORKS, SHARES, ACTIONS, isProject, KINDS, TYPES, WEAPONS, basic, duration, extraSlots, kindIndex, machine } from './content'
import { compact,expand } from './dense'
import { MAX_BUILDINGS, MAX_PACKET, validBasin, validSiteYields } from './validate'
import { MAX_WORLD_FRAME } from './expeditionFrames'
import { baseLimit, firstLimit, FIRST_LIMIT, GROWTH_SLOTS, OPENING, type MusterView } from './muster'
import { FULL_RECRUIT, productionCeiling } from './economy'
import { online } from './map'

const encode = new TextEncoder()
const decode = new TextDecoder('utf-8', { fatal: true })

// Numeric input bounds and edge masking are applied even in a private room.
// Never use a peer-provided position, hit result or timer as a guest command.
export function cleanInput(v: Partial<Input> | null | undefined, soloGrowth = false): Input | null {
  if (!v || !Number.isFinite(v.dx) || !Number.isFinite(v.dy)) return null
  const pointAim = v.ground
  if (pointAim !== undefined && (!pointAim || !Number.isFinite(pointAim.x) || !Number.isFinite(pointAim.y) || !Number.isFinite(v.aim))) return null
  const dx = clamp(v.dx!, -1, 1),
    dy = clamp(v.dy!, -1, 1)
  if (v.edit!==undefined && (!Number.isInteger(v.edit)|| v.edit < -1 || v.edit >= MAX_BUILDINGS || v.interact || v.project)) return null
  const lastTick = soloGrowth ? Number.MAX_SAFE_INTEGER : ARMY_DURATION * 60
  const revision=(n:number|undefined,max=lastTick)=>n===undefined||(Number.isInteger(n)&&n>=0&&n<=max)
  if(v.editSerial!==undefined && (v.edit===undefined||v.edit<0||!revision(v.editSerial,1_000_000)||!v.editSerial))return null
  // Site-based technology orders belonged to the old protocol. The only
  // valid civilization command is a content key with no map coordinates.
  if (v.project !== undefined || (v.lineage !== undefined && !isLineage(v.lineage))) return null
  const expect = v.expect
  if (expect !== undefined && (!expect || !revision(expect.raised) || !revision(expect.serial,1_000_000) || !v.interact || !ACTIONS.includes(expect.action) || isProject(expect.action) ||
      (expect.replaces!==undefined && (!Number.isInteger(expect.replaces)||expect.replaces < 0 || expect.replaces>=MAX_BUILDINGS)) ||
      !Number.isInteger(expect.target) || expect.target < -1 || expect.target > 10000)) return null
  if (expect && (expect.action === 'sail'
    ? expect.replaces !== undefined || (expect.pier !== 0 && expect.pier !== 1) ||
      !Number.isInteger(expect.landing) || expect.landing! < -1 || expect.landing! >= MAX_BUILDINGS ||
      expect.serial === undefined || (expect.landing === -1) !== (expect.serial === 0)
    : expect.pier !== undefined || expect.landing !== undefined)) return null
  const style = v.style
  if (style !== undefined && (!style || !Number.isInteger(style.life) || !revision(style.life) ||
    !BASH_STYLES.includes(style.style))) return null
  if (v.awaken !== undefined && !LEGENDS.includes(v.awaken)) return null
  if (v.invoke !== undefined && v.invoke !== true) return null
  const discovery=v.discover
  if(discovery!==undefined&&(!discovery||!DISCOVERIES.includes(discovery.kind)||
    !Number.isSafeInteger(discovery.id)||discovery.id===0||(!soloGrowth&&(discovery.id< -80||discovery.id>10000))||
    (discovery.id<0)!==(discovery.kind==='bloodRite')))return null
  const work=v.works
  if(work!==undefined&&(!work||!WORKS.includes(work.action)||work.action==='cancelProject'||
    (work.action==='prioritize'||work.action==='skipWork'
      ? work.slot<0 || (work.purpose!=='mend' && work.purpose!=='fort' && work.purpose!=='castle')
      : work.purpose!==undefined)||
    !Number.isInteger(work.site)||work.site< -1||work.site>9||
    !Number.isInteger(work.slot)||work.slot< -1||work.slot>=MAX_BUILDINGS||
    !Number.isInteger(work.raised)||work.raised<0||work.raised>lastTick||
    !Number.isInteger(work.serial)||work.serial<0||work.serial>1_000_000))return null
  const point = v.dispatch
  if (point && point !== true && point.scout !== undefined &&
      (point.scout !== true || point.op !== 'create' || point.share !== 10 || point.review || point.plan || point.stamp !== undefined)) return null
  const plan = point && point !== true ? point.plan : undefined
  if (plan !== undefined && (
    !point || point === true || !point.review || !point.slot || !point.share ||
    !point.op || point.op === 'send' || point.op === 'recall' ||
    (point.op === 'create') !== (point.stamp === undefined) ||
    !plan || !Number.isInteger(plan.at) || !revision(plan.at) ||
    !Number.isInteger(plan.terrain) || !revision(plan.terrain, 0xffffffff) ||
    !Number.isInteger(plan.posture) || !revision(plan.posture, 16383) ||
    !Number.isInteger(plan.endpoint) || !revision(plan.endpoint, FIELD.width * 4 * 65536 + FIELD.height * 4) ||
    !Number.isInteger(plan.landing) || !revision(plan.landing) ||
    typeof plan.party !== 'string' || plan.party.length > 900 || plan.party.length % 3 ||
    !/^[A-Za-z0-9_-]+$/.test(plan.party) ||
    (plan.route === 'land' ? plan.landing !== 0 :
      (plan.route !== 'walk' && plan.route !== 'ferry') || point.op === 'reinforce' ||
      point.share !== 15 || point.review.mission !== 'raid' || point.review.post < 0)
  )) return null
  const reviewed = plan && {
    at: plan.at, route: plan.route, terrain: plan.terrain, party: plan.party,
    endpoint: plan.endpoint, posture: plan.posture, landing: plan.landing,
  }
  const check = point && point !== true ? point.review : undefined
  if (check !== undefined && (!check || !MISSIONS.includes(check.mission) ||
    !Number.isInteger(check.site) || check.site < -1 || check.site > 9 ||
    !Number.isInteger(check.post) || check.post < -1 || check.post >= MAX_BUILDINGS ||
    (check.site >= 0 && check.post >= 0) ||
    !Number.isInteger(check.raised) || !revision(check.raised) ||
    !Number.isInteger(check.serial) || !revision(check.serial, 1_000_000))) return null
  const review = check && { mission: check.mission, site: check.site, post: check.post, raised: check.raised, serial: check.serial }
  if(v.recallAll!==undefined&&(v.order!=='follow'||v.recallAll!==true))return null
  if([style,discovery,v.awaken,v.invoke,work,v.lineage,v.interact,v.order,v.edit!==undefined,v.pin,point].filter(Boolean).length>1)return null
  if(point&&point!==true&&(
    (point.slot!==undefined&&(!Number.isInteger(point.slot)||point.slot<1||point.slot>3))||
    !revision(point.stamp)||
    (point.share!==undefined&&!SHARES.includes(point.share))||
    (point.op!==undefined&&point.op!=='reinforce'&&point.op!=='recall'&&point.op!=='create'&&point.op!=='retarget'&&point.op!=='send')))return null
  const dispatch =
    point === true
      ? true
      : point && Number.isFinite(point.x) && Number.isFinite(point.y)
        ? { x: clamp(point.x, 34, FIELD.width - 34), y: clamp(point.y, 34, FIELD.height - 34), ...(review?{review}:{}), ...(reviewed?{plan:reviewed}:{}), ...(point.stamp!==undefined?{stamp:point.stamp}:{}), ...(point.op?{op:point.op}:{}), ...(point.slot?{slot:point.slot}:{}), ...(point.share?{share:point.share}:{}), ...(point.scout ? {scout:true as const} : {}) }
        : undefined
  return {
    ...(style ? {style:{life:style.life, style:style.style}} : {}),
    ...(v.recallAll ? { recallAll:true } : {}),
    ...(v.awaken ? { awaken: v.awaken } : {}),
    ...(v.invoke ? { invoke: true as const } : {}),
    ...(discovery?{discover:{kind:discovery.kind,id:discovery.id}}:{}),
    ...(work?{works:{action:work.action,site:work.site,raised:work.raised,slot:work.slot,serial:work.serial,...(work.purpose?{purpose:work.purpose}:{})}}:{}),
    ...(v.lineage ? { lineage: v.lineage } : {}),
    ...(v.edit!==undefined ? {edit:v.edit} : {}),
    ...(v.editSerial!==undefined ? {editSerial:v.editSerial} : {}),
    ...(expect ? {expect: {action:expect.action,target:expect.target,
      ...(expect.pier !== undefined ? { pier: expect.pier, landing: expect.landing } : {}),
      ...(expect.raised!==undefined?{raised:expect.raised}:{}),...(expect.serial!==undefined?{serial:expect.serial}:{}),...(expect.replaces!==undefined?{replaces:expect.replaces}:{})}} : {}),
    ...(v.pin === true ? { pin: true } : {}),
    ...(v.interact === true ? { interact: true } : {}),
    ...(dispatch ? { dispatch } : {}),
    dx,
    dy,
    ...(pointAim ? {ground:{x:clamp(pointAim.x,0,FIELD.width),y:clamp(pointAim.y,0,FIELD.height)}}:{}),
    aim: Number.isFinite(v.aim) ? clamp(v.aim!, -Math.PI, Math.PI) : null,
    held: typeof v.held === 'number' ? v.held & 3 : 0,
    press: typeof v.press === 'number' ? v.press & 63 : 0,
    auto: v.auto === true,
    order: v.order && ORDERS.includes(v.order) ? v.order : undefined,
  }
}

function fighter(h: Fighter, expedition = false, field = FIELD) {
  return (
    !!h &&
    Number.isInteger(h.life) && h.life >= 0 && h.life <= ARMY_DURATION * 60 &&
    ['light', 'heavy', 'bash', 'rush', 'idle', 'dash', 'block', 'stagger', 'windup', 'dead'].includes(h.act) &&
    typeof h.moving === 'boolean' &&
    ORDERS.includes(h.order) &&
    Number.isSafeInteger(h.orderTick) &&
    (h.order === 'hold' ? !!h.post && Number.isFinite(h.post.x) && Number.isFinite(h.post.y) : h.post === null) &&
    [
      h.x,
      h.y,
      h.dir,
      h.time,
      h.hp,
      h.stamina,
      h.bash,
      h.dash,
      h.rush,
      h.horn,
      h.back,
      h.slot,
      h.hurt,
      h.buff,
      h.parry,
      h.kills,
      h.downs,
      h.invuln,
      h.chain,
    ].every(Number.isFinite) &&
    (expedition ? h.growth !== undefined : h.growth === undefined) && validProgress(h) &&
    h.hp >= 0 && h.hp <= maxHealth(h) && h.parry>=0 && h.parry<=1 &&
    Math.abs(h.dir) <= Math.PI + 0.001 &&
    h.stamina >= 0 &&
    h.stamina <= maxStamina(h) &&
    h.back >= 0 &&
    h.x >= 0 &&
    h.x <= field.width &&
    h.y >= 0 &&
    h.y <= field.height &&
    (h.lastDeath === undefined || (!!h.lastDeath &&
      Number.isFinite(h.lastDeath.x) && h.lastDeath.x >= 0 && h.lastDeath.x <= field.width &&
      Number.isFinite(h.lastDeath.y) && h.lastDeath.y >= 0 && h.lastDeath.y <= field.height)) &&
    (h.weapon === undefined || WEAPONS.includes(h.weapon)) &&
    (h.kind === undefined || (KINDS.includes(h.kind) && !TYPES[h.kind].air && h.hp<=TYPES[h.kind].hp && h.back>0 && h.slot>=0 && !h.weapon)) &&
    (h.kind!==undefined || (h.reload===undefined && h.stun===undefined && h.wind===undefined && h.failure===undefined)) &&
    (h.turning===undefined || (h.kind==='tank' && h.turning===true)) &&
    (h.wind === undefined || (Number.isFinite(h.wind) && h.wind>0 && h.wind<=2)) &&
    (h.stun === undefined || (Number.isFinite(h.stun) && h.stun>=0 && h.stun<=60)) &&
    (h.reload === undefined || (Number.isFinite(h.reload) && h.reload>=0 && h.reload<=60)) &&
    (h.failure===undefined || ['patient','capacity','blocked'].includes(h.failure)) &&
    (h.guide===undefined || (!!h.guide && typeof h.guide.target==='boolean' &&
      Number.isFinite(h.guide.x) && h.guide.x>=0 && h.guide.x<=field.width &&
      Number.isFinite(h.guide.y) && h.guide.y>=0 && h.guide.y<=field.height &&
      Number.isFinite(h.guide.radius) && h.guide.radius>=0 && h.guide.radius<=420))
  )
}

const slots = (s: Summary) => (s.growth ? GROWTH_SLOTS : s.size + (s.basin ? extraSlots(s.size) : 0))
const bytes = (s: Summary) => (s.basin ? 10 : 8)

// Include every issued base slot, even if dead. After the first paid wave
// keep the complete bonus range, including during a training outage. No
// bitmap or previous packet is needed for a reconnect or a skipped frame.
const issued = (m: MusterView, slot: number) =>
  slot >= 0 && slot < GROWTH_SLOTS && (slot < m.entered || (slot >= firstLimit(m) && m.paid > 0))

function rosterBytes(s: Summary) {
  if (!s.growth) return bytes(s) * 2 * slots(s)
  let count = 0
  for (const t of s.basin!.teams) {
    const m = t.muster!
    count += m.entered + (m.paid ? GROWTH_SLOTS - firstLimit(m) : 0)
  }
  return bytes(s) * count
}

function reconciled(s: Summary, side: Side) {
  const b = s.basin!,
    team = b.teams[side],
    m = team.muster!,
    q = team.supply
  const record = b.record?.[side]
  const opening = reserveSize(OPENING)
  const productionLimit = productionCeiling(OPENING, s.tick)
  const bonus = team.cap - baseLimit(team.era)
  return (
    s.count[side] === m.entered + m.paid - m.losses &&
    s.reserves[side] === opening + q.produced - m.paid &&
    m.eligible <= Math.max(0, team.cap - s.count[side]) &&
    m.eligible + Number(!!m.recoverAt) <= m.losses + bonus &&
    q.produced * FULL_RECRUIT + q.progress <= productionLimit &&
    q.sent <= m.paid &&
    (!m.paid || q.at >= WAVE_PERIOD * 60) &&
    (!bonus || b.buildings.some((p) => p.owner === side && p.kind === 'training' && online(p))) &&
    (s.outcome === null ? !record : record?.losses === m.losses) &&
    (!team.era || !!m.opened || s.outcome !== null)
  )
}

function valid(s: Summary) {
  if (s?.contacts !== undefined || s?.partner !== undefined) return false
  if (
    !s ||
    s.protocol !== PROTOCOL ||
    !validAck(s.ack, s.tick) ||
    !validArmy(s.size, s.growth) || 'coop' in s ||
    !Number.isSafeInteger(s.round) ||
    !Number.isSafeInteger(s.tick) ||
    s.tick < 0 ||
    s.tick > duration(s.size) * 60 ||
    (s.growth && !s.basin) ||
    (s.basin !== undefined && !validBasin(s.basin, s.size, s.tick, s.growth)) ||
    ![s.heroes, s.chops, s.camps, s.count, s.reserves, s.wave, s.exposed].every(
      (a) => Array.isArray(a) && a.length === 2,
    ) ||
    !Array.isArray(s.fx) ||
    s.fx.length > 96 ||
    !validReleases(s, slots(s)) ||
    ![null, 'draw', 0, 1].includes(s.outcome)
  )
    return false
  for (const side of SIDES) {
    const record=s.basin?.record?.[side]
    if (s.growth && !reconciled(s, side)) return false
    if(record && (s.outcome===null || (!s.growth && record.losses>4*s.size) || (record.empty??0)>s.tick ||
      (record.breach?.at??0)>s.tick || (record.setback?.at??0)>s.tick))return false
    const q=s.basin?.teams[side].supply
    if(q && (q.at>s.tick || (q.change && q.change.at>s.tick) ||
      q.produced>Math.floor(productionCeiling(s.size,s.tick)/FULL_RECRUIT) ||
      (q.progress && s.reserves[side]===reserveSize(s.size)))) return false
    const h = s.heroes[side],
      c = s.chops[side]
    if (
      !fighter(h) ||
      (h.echoUntil !== undefined && (!Number.isInteger(h.echoUntil) || h.echoUntil < s.tick ||
        h.echoUntil > s.tick + SKILLS.echoTicks || h.back || !h.hp || h.slot !== -1 ||
        (s.basin?.teams[side].mastery ?? 0) < 2)) ||
      ((h.back || !h.hp || h.slot !== -1) && (s.basin?.teams[side].riposte !== undefined || s.basin?.teams[side].rallyStrike !== undefined)) ||
      h.side !== side ||
      typeof s.exposed[side] !== 'boolean' ||
      !Number.isInteger(h.slot) ||
      h.slot < -1 ||
      h.slot >= slots(s) ||
      !Number.isInteger(s.count[side]) ||
      s.count[side] < 0 ||
      s.count[side] > slots(s) ||
      !Number.isInteger(s.reserves[side]) ||
      s.reserves[side] < 0 ||
      s.reserves[side] > reserveSize(s.size) ||
      !Number.isFinite(s.wave[side]) ||
      s.wave[side] < 0 ||
      s.wave[side] > WAVE_PERIOD ||
      !Number.isFinite(s.camps[side]) ||
      s.camps[side] < 0 ||
      s.camps[side] > CAMP_HP
    )
      return false
    if (
      c !== null &&
      (!c ||
        !Number.isInteger(c.slot) ||
        c.slot < 0 ||
        c.slot >= slots(s) ||
        !Number.isFinite(c.dir) ||
        !Number.isFinite(c.time))
    )
      return false
  }
  return s.fx.every(
    (e) =>
      e && e.moment === undefined &&
      SIDES.includes(e.side) &&
      [
        'light',
        'heavy',
        'bash',
        'rush',
        'chop',
        'parry',
        'guard',
        'break',
        'evade',
        'hit',
        'dash',
        'cleave',
        'horn',
        'defeat',
        'return',
        'fall',
        'interrupt',
        'siege',
        'tired',
        'perfect',
      ].includes(e.kind) &&
      (e.kind !== 'bash' || (Number.isInteger(e.amount) && e.amount >= 0 && e.amount < BASH_STYLES.length)) &&
      [e.x, e.y, e.dir, e.amount].every(Number.isFinite),
  )
}

// Preview state is local to the issuing seat until the simulation commits.
// Never mutate live teams and never consume the effect queue a second time.
function forSeat(info:Summary, seat:Side):Summary {
  const b=info.basin
  const enemy=seat===0?1:0
  let heroes=info.heroes
  const hidden=heroes[enemy]
  if(hidden.guide||hidden.failure||hidden.lastDeath){
    heroes=[...heroes]
    heroes[enemy]={...hidden,guide:undefined,failure:undefined,lastDeath:undefined}
  }
  if(!b)return heroes===info.heroes ? info : {...info,heroes}
  const teams:typeof b.teams=[...b.teams]
  const t=teams[enemy]
  teams[enemy]={...t,policy:undefined,alarmUntil:undefined,returningAt:undefined,returnReady:undefined,explored:undefined,fires:undefined,surveyed:undefined,sightedAt:undefined,candidates:undefined,onlyHelper:undefined,focus:null,editing:-1,note:null,action:null,noteAt:0,commitAt:0,pending:undefined,
    siteYields:undefined,maintenance:{available:false,auto:false,improve:false,paused:false,queue:{}},
    squads:t.squads.map(q=>q?{...q,landingTarget:undefined,landingSerial:undefined}:null)}
  const partner=info.partner?.lastDeath ? {...info.partner,lastDeath:undefined} : info.partner
  return {...info, heroes, partner, basin:{...b,teams}}
}

function json(value: unknown) {
  return JSON.stringify(value, (_k, v) =>
    typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v,
  )
}

// Encode public map and action rows once. Both seats see the committed
// direction and footprint. An uncommitted pointer, a failed attack and a
// pending order stay on their owner's seat. Match pack() key order.
function pairedHeaders(info: Summary, guestAck: Summary['ack']) {
  const {protocol, basin, ack, round, tick, size, heroes, ...rest}=compact(info)
  const prefix='{"protocol":'+protocol+',"ack":'
  const header=',"round":'+round+',"tick":'+tick+',"size":'+size+',"heroes":'
  const tail=','+json(rest).slice(1)
  const shared=heroes.some(h=>h.guide||h.failure||h.lastDeath)?undefined:json(heroes)
  if(!basin){
    const common=(s:Side)=>header+(shared??json(forSeat(info,s).heroes))+tail
    return [prefix+json(ack)+common(0),prefix+json(guestAck)+common(1)]
  }
  const {teams: _teams,...map}=basin
  const fields=','+json(map).slice(1)+header
  const seat=(s:Side, receipts:Summary['ack'])=>{
    const view=forSeat(info,s)
    return prefix+json(receipts)+',"basin":{"teams":'+json(view.basin!.teams)+fields+(shared??json(view.heroes))+tail
  }
  return [seat(0,ack),seat(1,guestAck)]
}

function header(info: Summary, encoded?: string) {
  const meta = encode.encode(encoded ?? json(compact(info)))
  // The local worker also sends the frontier economy. Keep the small
  // header for ordinary frames and the strict size ceiling for rooms.
  const offset=meta.length>65535 ? 6 : 2
  const data = new ArrayBuffer(offset + meta.length + rosterBytes(info))
  if (data.byteLength >= MAX_PACKET && !info.basin?.frontier) throw new Error('Frame exceeds transport limit')
  const view = new DataView(data)
  if(offset===6)view.setUint32(2,meta.length)
  else view.setUint16(0, meta.length)
  new Uint8Array(data, offset, meta.length).set(meta)
  return { data, start: meta.length + offset }
}

// Two bytes encode the role and combat assignment including dispatch eligibility.
// Expansion slots are reserved up front so possession IDs stay stable.
function units(game: Battle, info: Summary, encoded?: string) {
  const { data, start } = header(info, encoded)
  const view = new DataView(data)
  const positions = recordPositions(game)
  let i = start
  for (const side of SIDES) {
    const base = side * game.army.troops[side].length * 2
    const m = info.basin?.teams[side].muster
    for (const u of game.army.troops[side]) {
      if (m && !issued(m, u.slot)) continue
      const x = Math.max(0, Math.round(u.x * 4)), y = Math.max(0, Math.round(u.y * 4))
      view.setUint16(i, x)
      view.setUint16(i + 2, y)
      if (positions) {
        const index = base + u.slot * 2
        positions[index] = u.hp ? x : 0
        positions[index + 1] = y
      }
      view.setInt8(i + 4, Math.round((u.dir / Math.PI) * 127))
      view.setUint8(i + 5, u.away?0:Math.ceil(u.hp))
      // Swings last at most 0.37s, leaving the high bit for a disabled vehicle.
      const offline = info.basin && machine(u.kind) && u.stun > 0.85
      view.setUint8(i + 6, Math.min(127, Math.round(u.swing * 255)) | (offline ? 128 : 0))
      view.setUint8(i + 7, (u.moving ? 128 : 0) | Math.round(u.hurt * 255))
      if (info.basin) {
        view.setUint8(i + 8, kindIndex[u.kind] | (u.trained ? 128 : 0))
        view.setUint8(
          i + 9,
          (!side && game.partner && (u.captain??0)!==game.seatId ? 0 : u.group) |
            (u.hp && reserved(game.basin!, u) ? 4 : 0) |
            (seniority(u) << 3) |
            ((u.coveredUntil ?? 0) > game.tick ? 32 : 0) |
            (u.recovering ? 64 : 0) |
            (u.guard && u.hp ? 128 : 0),
        )
      }
      i += bytes(info)
    }
  }
  return { data, start }
}

export function pack(game: Battle, seat: Side = 0, summary?: Summary): ArrayBuffer {
  const info = summary ?? game.summary()
  if (!summary) info.ack = game.seats[seat].ack
  return units(game, forSeat(info, seat)).data
}

export function packSeats(game: Battle): Pair<ArrayBuffer> {
  const info = game.summary()
  const [blue, red] = pairedHeaders(info, game.seats[1].ack)
  const host = units(game, info, blue)
  const guest = header(info, red)
  new Uint8Array(guest.data, guest.start).set(new Uint8Array(host.data, host.start))
  return [host.data, guest.data]
}

/** Check the actual binary bodies against the public accounting. A fighter
 * transfer hides exactly one roster HP field. It never creates a second body.
 * Historical projectiles may reference the dead but not a locked base slot. */
function growthRoster(s: Summary, armies: Pair<Unit[]>) {
  const b = s.basin!
  for (const side of SIDES) {
    const t = b.teams[side],
      m = t.muster!,
      h = s.heroes[side],
      army = armies[side]
    const fielded = (slot: number) => issued(m, slot)
    const serial = (id: number, slot?: number) =>
      (id > 0 && id <= m.entered && (slot === undefined || id === slot + 1)) ||
      (id > GROWTH_SLOTS && id <= GROWTH_SLOTS + m.paid)
    const occupied = (slot: number) => slot >= 0 && (slot === h.slot || army[slot].hp > 0)
    let total = 0,
      ground = 0,
      bonus = 0
    if (h.slot >= 0) {
      const body = army[h.slot]
      if (!h.hp || !h.back || !h.kind || h.kind !== body.kind || body.hp || !fielded(h.slot)) return false
    } else if (h.kind || (h.back && h.hp)) return false
    for (let slot = 0; slot < army.length; slot++) {
      const u = army[slot],
        role = TYPES[u.kind!]
      if (!occupied(slot)) continue
      if (!fielded(slot) || u.hp > role.hp || !!role.major !== (slot === t.major)) return false
      if (slot >= FIRST_LIMIT) bonus++
      total++
      if (!role.air) ground++
    }
    if (
      total !== s.count[side] ||
      ground !== t.ground ||
      bonus > m.paid ||
      [t.major, t.assetSlot, t.crew, t.captain].some((i) => i >= 0 && !occupied(i))
    )
      return false
    if (t.captain >= 0 && !serial(t.captainSerial, t.captain)) return false
    for (const v of b.sites)
      if (v.rescue?.side === side && v.rescue.riders.some((id) => !serial(id))) return false
    for (const v of Object.values(t.candidates ?? {})) if (v?.veteran && !serial(v.veteran)) return false
    if (s.chops[side] && !occupied(s.chops[side]!.slot)) return false
    for (const a of b.buildings) if (a.owner === side && a.worker >= 0 && !army[a.worker].hp) return false
    for (const p of b.loot) if (p.owner === side && p.worker >= 0 && !army[p.worker].hp) return false
    for (const mark of b.bites) if (mark.side === side && !occupied(mark.slot)) return false
    for (const z of b.zones) if (z.owner === side && z.source >= 0 && !fielded(z.source)) return false
    for (const r of s.releases)
      if (r.side === side && r.slot >= 0 && (!fielded(r.slot) || !serial(r.serial, r.slot))) return false
  }
  return true
}

export function unpack(data: ArrayBuffer): Frame {
  return decodeFrame(data, false)
}

// The caller selects this path only for the local expanding-army worker.
// A room packet cannot opt into it by supplying fields in its header.
export function unpackSolo(data: ArrayBuffer): Frame {
  return decodeFrame(data, true)
}

// A living world has no PvP round deadline or fixed starting roster. The
// negotiated mode, both friendly captains and the generated map are required
// before changing terrain or using any counts to read the binary roster.
function validExpedition(s: Summary) {
  const b = s?.basin
  const j = b?.journey
  const towns = b?.frontier?.towns
  // On the first packet the guest may still have the previous campaign's
  // atlas. Validate against the requested preset before switching terrain.
  const field = b?.borderlands === true ? BORDERLANDS_FIELD : CLASSIC_FIELD
  if (!s || s.protocol !== PROTOCOL || s.size !== OPENING || s.growth !== true ||
      'coop' in s || !Number.isSafeInteger(s.round) || s.round < 1 ||
      !Number.isSafeInteger(s.tick) || s.tick < 0 || !validAck(s.ack, s.tick) ||
      ![null, 'draw', 0, 1].includes(s.outcome) ||
      !s.partner || s.partner.side !== 0 || !fighter(s.partner,true,field) ||
      !b || !j?.opening || !Number.isInteger(b.worldSeed) || b.worldSeed! < 0 || b.worldSeed! > 0xffffffff ||
      !Array.isArray(towns) || !towns.length || towns.length > 64 ||
      !towns.every((t, id) => t?.id === id && Number.isFinite(t.x) && Number.isFinite(t.y)) ||
      !Array.isArray(j.pledged) || !Array.isArray(j.hoard?.found) || !j.hoard.worn ||
      ![j.company,j.partnerCompany].every(a => Array.isArray(a) && a.length<=GROWTH_SLOTS &&
        a.every(i=>Number.isInteger(i) && i>=0 && i<GROWTH_SLOTS)) ||
      j.replacements!==undefined&&!validReplacements(j.replacements,j.company!) ||
      !j.partnerWorn || j.partnerMastery !== s.partner.growth || !Number.isInteger(s.partner.slot) ||
      s.partner.slot < -1 || s.partner.slot >= GROWTH_SLOTS ||
      typeof j.founded !== 'boolean' || typeof j.ready !== 'boolean' ||
      !Array.isArray(b.sites) || b.sites.length !== 10 ||
      !Array.isArray(b.wilderness) || b.wilderness.length > 50 ||
      !Array.isArray(b.creatures) || b.creatures.length > 400 ||
      !Array.isArray(b.buildings) || b.buildings.length > MAX_BUILDINGS ||
      !Array.isArray(s.fx) || s.fx.length > 96 || !Array.isArray(s.releases) ||
      ![s.heroes, s.chops, s.camps, s.count, s.reserves, s.wave, s.exposed, b.teams].every(
        pair => Array.isArray(pair) && pair.length === 2,
      )) return false
  if(j.founding?.flag!==undefined&&!validFlag(j.founding.flag))return false
  const realm = j.realms
  if (!Array.isArray(b.zones) || b.zones.length > 64 || !b.zones.every(z => z && (z.captain === undefined ||
      (z.owner === 0 && SIDES.includes(z.captain))))) return false
  if (realm !== undefined) {
    if(realm?.otherFlag!==undefined&&!validFlag(realm.otherFlag))return false
    const indexes = (a: number[], size: number) => Array.isArray(a) && a.length <= size &&
      a.every(i => Number.isInteger(i) && i >= 0 && i < size) && new Set(a).size === a.length
    const validSeat = (id: number) => Number.isInteger(id) && id >= -1 && id < towns.length
    if (!realm || !SIDES.includes(realm.captain) || !['war','peace'].includes(realm.mode) || typeof realm.otherFounded !== 'boolean' ||
        !validSeat(realm.otherSeat) || !validSeat(j.seat) || !indexes(j.pledged, towns.length) ||
        !indexes(realm.otherTowns, towns.length) || realm.otherTowns.some(i => j.pledged.includes(i)) ||
        realm.otherSites!==undefined && !indexes(realm.otherSites, b.sites.length) ||
        !indexes(realm.otherPosts, b.buildings.length) || !indexes(realm.otherWild, b.wilderness.length) ||
        !Number.isInteger(realm.limit) || realm.limit < 1 || realm.limit > firstLimit(b.teams[0]?.muster) / 2 ||
        !Number.isInteger(realm.entered) || realm.entered < 0 || realm.entered > firstLimit(b.teams[0]?.muster) / 2 ||
        !Number.isSafeInteger(realm.paid) || realm.paid < 0 ||
        realm.population !== j.company!.length || realm.population > realm.entered) return false
  }
  for (const side of SIDES) {
    const hero = s.heroes[side]
    const team = b.teams[side]
    const muster = team?.muster
    if (!fighter(hero,!side,field) || hero.side !== side || !Number.isInteger(hero.slot) ||
        (!side && !validProgress(hero,team)) ||
        hero.slot < -1 || hero.slot >= GROWTH_SLOTS || !team || !Array.isArray(team.squads) ||
        // The roster layout is fixed at creation. Allied realms can later go to war.
        !muster || (muster.expanded !== undefined && (muster.expanded !== true || side !== 0)) ||
        !Number.isInteger(muster.entered) || muster.entered < 0 || muster.entered > firstLimit(muster) ||
        !Number.isSafeInteger(muster.paid) || muster.paid < 0 || !validSiteYields(b,team,s.size,s.tick)) return false
  }
  return true
}

export function unpackExpedition(data: ArrayBuffer): Frame {
  if (data.byteLength > MAX_WORLD_FRAME) throw new Error('Bad world size')
  return decodeFrame(data, true, true)
}

function decodeFrame(data: ArrayBuffer, soloGrowth: boolean, expedition = false): Frame {
  if (data.byteLength < 3 || (!soloGrowth && data.byteLength >= MAX_PACKET)) throw new Error('Bad frame size')
  const view = new DataView(data)
  const offset=soloGrowth && !view.getUint16(0) ? 6 : 2
  const length = offset===6 ? view.getUint32(2) : view.getUint16(0)
  if (!length || length + offset > data.byteLength) throw new Error('Bad frame size')
  const raw = decode.decode(new Uint8Array(data, offset, length))
  // The worker sends game identifiers, never markup or escaped user text.
  if (expedition && /[<>\\]|"(__proto__|constructor|prototype)"\s*:/.test(raw))
    throw new Error('Bad world strings')
  const s: Summary = expand(JSON.parse(raw))
  if (expedition && !validExpedition(s)) throw new Error('Bad world frame')
  // Rampart validation must use the same seeded geometry on both seats.
  const seed=s?.basin?.worldSeed, previous=atlas.seed, expanded=atlas.expandedTowns, large=atlas.borderlands
  if(s?.basin?.borderlands!==undefined&&(!soloGrowth||s.basin.borderlands!==true||!s.basin.journey?.opening))
    throw new Error('Bad campaign geography')
  if (seed !== undefined && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff)
    configureWorld(seed,soloGrowth && !!s.basin?.journey?.opening,!!s.basin?.borderlands)
  // Local orders can change a roster between ticks. The peer schema assumes
  // a settled tick and bounds all timestamps and event IDs to one round.
  const accepted = soloGrowth ? s?.growth === true && !!s.basin : valid(s)
  if (!accepted || data.byteLength !== length + offset + rosterBytes(s)) {
    if (atlas.seed !== previous || atlas.expandedTowns !== expanded||atlas.borderlands!==large) configureWorld(previous,expanded,large)
    throw new Error('Bad frame')
  }
  const armies: Pair<Unit[]> = [[], []]
  let i = length + offset
  for (const side of SIDES) {
    const m = s.basin?.teams[side].muster
    for (let j = 0; j < slots(s); j++) {
      if (m && !issued(m, j)) {
        armies[side].push({ kind: basic(j), x: 0, y: 0, hp: 0, dir: 0, moving: false, swing: 0, hurt: 0 })
        continue
      }
      const flags = view.getUint8(i + 7)
      const job = s.basin ? view.getUint8(i + 8) : 0
      const kind = KINDS[job & 127]
      const duty = s.basin ? view.getUint8(i + 9) : 0
      const group = duty & 3
      if ((group && (duty & 128)) || (duty & 24) === 24 || (group && !s.basin!.teams[side].squads[group - 1]))
        throw new Error('Bad soldier assignment')
      if (!kind) throw new Error('Bad soldier type')
      const x = view.getUint16(i) / 4, y = view.getUint16(i + 2) / 4
      const dir = (view.getInt8(i + 4) / 127) * Math.PI, hp = view.getUint8(i + 5)
      const action = view.getUint8(i + 6), swing = (action & 127) / 255
      const hurt = (flags & 127) / 255, moving = !!(flags & 128)
      const unit: Unit = s.basin ? {
        kind,
        group,
        veteran: (duty >> 3) & 3,
        covered: !!(duty & 32),
        recovering: !!(duty & 64),
        guard: !!(duty & 128),
        busy: !!(duty & 4),
        trained: !!(job & 128),
        x, y, dir, hp, swing, hurt, moving,
      } : { x, y, dir, hp, swing, hurt, moving }
      if (action & 128) unit.offline = true
      armies[side].push(unit)
      i += bytes(s)
    }
  }
  if (s.growth && !soloGrowth && !growthRoster(s, armies)) throw new Error('Bad growth roster')
  // The binary rows cover both human companies. From here on, counters and
  // roster limits describe only the company controlled on this screen.
  const journey = s.basin?.journey
  if (soloGrowth && journey?.realms && s.basin) {
    const human = s.basin.teams[0]
    human.cap = journey.realms.limit
    s.count[0] = journey.realms.population
    const {entered, paid, population} = journey.realms
    human.muster = {...human.muster!, entered, paid, losses: entered + paid - population}
    human.ground = journey.company!.filter(i => !TYPES[armies[0][i].kind!]?.air).length
  }
  return { ...s, armies, soloGrowth: soloGrowth || undefined }
}
