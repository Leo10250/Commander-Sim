import {
  FIELD,
  ARMIES,
  CAMP_HP,
  HERO_HP,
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
import { reserved } from './squads'
import { MISSIONS, BASH_STYLES, DISCOVERIES, WORKS, SHARES, ACTIONS, isProject, KINDS, TYPES, WEAPONS, duration, extraSlots, kindIndex, machine } from './content'
import { compact,expand } from './dense'
import { MAX_BUILDINGS, MAX_PACKET, validBasin } from './validate'

const encode = new TextEncoder()
const decode = new TextDecoder('utf-8', { fatal: true })

// Numeric input bounds and edge masking are applied even in a private room.
// Never use a peer-provided position, hit result or timer as a guest command.
export function cleanInput(v: Partial<Input> | null | undefined): Input | null {
  if (!v || !Number.isFinite(v.dx) || !Number.isFinite(v.dy)) return null
  const pointAim = v.ground
  if (pointAim !== undefined && (!pointAim || !Number.isFinite(pointAim.x) || !Number.isFinite(pointAim.y) || !Number.isFinite(v.aim))) return null
  const dx = clamp(v.dx!, -1, 1),
    dy = clamp(v.dy!, -1, 1)
  if (v.edit!==undefined && (!Number.isInteger(v.edit)|| v.edit < -1 || v.edit >= MAX_BUILDINGS || v.interact || v.project)) return null
  const revision=(n:number|undefined,max=72000)=>n===undefined||(Number.isInteger(n)&&n>=0&&n<=max)
  if(v.editSerial!==undefined && (v.edit===undefined||v.edit<0||!revision(v.editSerial,1_000_000)||!v.editSerial))return null
  const project = v.project
  const expect = v.expect
  if (project !== undefined && (!project || !revision(project.raised) || !isProject(project.action) || !Number.isInteger(project.target) ||
      project.target < -1 || project.target > 9 || v.interact)) return null
  if (expect !== undefined && (!expect || !revision(expect.raised) || !revision(expect.serial,1_000_000) || !v.interact || !ACTIONS.includes(expect.action) ||
      (expect.replaces!==undefined && (!Number.isInteger(expect.replaces)||expect.replaces < 0 || expect.replaces>=MAX_BUILDINGS)) ||
      !Number.isInteger(expect.target) || expect.target < -1 || expect.target > 10000)) return null
  const style = v.style
  if (style !== undefined && (!style || !Number.isInteger(style.life) || !revision(style.life) ||
    !BASH_STYLES.includes(style.style))) return null
  const discovery=v.discover
  if(discovery!==undefined&&(!discovery||!DISCOVERIES.includes(discovery.kind)||
    !Number.isInteger(discovery.id)||discovery.id===0||discovery.id< -80||discovery.id>10000||
    (discovery.id<0)!==(discovery.kind==='bloodRite')))return null
  const work=v.works
  if(work!==undefined&&(!work||!WORKS.includes(work.action)||
    (work.action==='prioritize'||work.action==='skipWork'
      ? work.slot<0 || (work.purpose!=='mend' && work.purpose!=='fort' && work.purpose!=='castle')
      : work.purpose!==undefined)||
    !Number.isInteger(work.site)||work.site< -1||work.site>9||
    !Number.isInteger(work.slot)||work.slot< -1||work.slot>=MAX_BUILDINGS||
    !Number.isInteger(work.raised)||work.raised<0||work.raised>72000||
    !Number.isInteger(work.serial)||work.serial<0||work.serial>1_000_000))return null
  const point = v.dispatch
  const check = point && point !== true ? point.review : undefined
  if (check !== undefined && (!check || !MISSIONS.includes(check.mission) ||
    !Number.isInteger(check.site) || check.site < -1 || check.site > 9 ||
    !Number.isInteger(check.post) || check.post < -1 || check.post >= MAX_BUILDINGS ||
    (check.site >= 0 && check.post >= 0) ||
    !Number.isInteger(check.raised) || !revision(check.raised) ||
    !Number.isInteger(check.serial) || !revision(check.serial, 1_000_000))) return null
  const review = check && { mission: check.mission, site: check.site, post: check.post, raised: check.raised, serial: check.serial }
  if(v.recallAll!==undefined&&(v.order!=='follow'||v.recallAll!==true))return null
  if([style,discovery,work,v.project,v.interact,v.order,v.edit!==undefined,v.pin,point].filter(Boolean).length>1)return null
  if(point&&point!==true&&(
    (point.slot!==undefined&&(!Number.isInteger(point.slot)||point.slot<1||point.slot>3))||
    (point.stamp!==undefined&&(!Number.isInteger(point.stamp)||point.stamp<0||point.stamp>72000))||
    (point.share!==undefined&&!SHARES.includes(point.share))||
    (point.op!==undefined&&point.op!=='reinforce'&&point.op!=='recall'&&point.op!=='create'&&point.op!=='retarget'&&point.op!=='send')))return null
  const dispatch =
    point === true
      ? true
      : point && Number.isFinite(point.x) && Number.isFinite(point.y)
        ? { x: clamp(point.x, 34, FIELD.width - 34), y: clamp(point.y, 34, FIELD.height - 34), ...(review?{review}:{}), ...(point.stamp!==undefined?{stamp:point.stamp}:{}), ...(point.op?{op:point.op}:{}), ...(point.slot?{slot:point.slot}:{}), ...(point.share?{share:point.share}:{}) }
        : undefined
  return {
    ...(style ? {style:{life:style.life, style:style.style}} : {}),
    ...(v.recallAll ? { recallAll:true } : {}),
    ...(discovery?{discover:{kind:discovery.kind,id:discovery.id}}:{}),
    ...(work?{works:{action:work.action,site:work.site,raised:work.raised,slot:work.slot,serial:work.serial,...(work.purpose?{purpose:work.purpose}:{})}}:{}),
    ...(project ? {project: {action:project.action,target:project.target,...(project.raised!==undefined?{raised:project.raised}:{})}} : {}),
    ...(v.edit!==undefined ? {edit:v.edit} : {}),
    ...(v.editSerial!==undefined ? {editSerial:v.editSerial} : {}),
    ...(expect ? {expect: {action:expect.action,target:expect.target,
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

function fighter(h: Fighter) {
  return (
    !!h &&
    Number.isInteger(h.life) && h.life >= 0 && h.life <= 72000 &&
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
    h.hp >= 0 &&
    h.hp <= HERO_HP && h.parry>=0 && h.parry<=1 &&
    Math.abs(h.dir) <= Math.PI + 0.001 &&
    h.stamina >= 0 &&
    h.stamina <= 100 &&
    h.back >= 0 &&
    h.x >= 0 &&
    h.x <= FIELD.width &&
    h.y >= 0 &&
    h.y <= FIELD.height &&
    (h.weapon === undefined || WEAPONS.includes(h.weapon)) &&
    (h.kind === undefined || (KINDS.includes(h.kind) && !TYPES[h.kind].air && h.hp<=TYPES[h.kind].hp && h.back>0 && h.slot>=0 && !h.weapon)) &&
    (h.kind!==undefined || (h.reload===undefined && h.stun===undefined && h.wind===undefined && h.failure===undefined)) &&
    (h.turning===undefined || (h.kind==='tank' && h.turning===true)) &&
    (h.wind === undefined || (Number.isFinite(h.wind) && h.wind>0 && h.wind<=2)) &&
    (h.stun === undefined || (Number.isFinite(h.stun) && h.stun>=0 && h.stun<=60)) &&
    (h.reload === undefined || (Number.isFinite(h.reload) && h.reload>=0 && h.reload<=60)) &&
    (h.failure===undefined || ['patient','capacity','blocked'].includes(h.failure)) &&
    (h.guide===undefined || (!!h.guide && typeof h.guide.target==='boolean' &&
      Number.isFinite(h.guide.x) && h.guide.x>=0 && h.guide.x<=FIELD.width &&
      Number.isFinite(h.guide.y) && h.guide.y>=0 && h.guide.y<=FIELD.height &&
      Number.isFinite(h.guide.radius) && h.guide.radius>=0 && h.guide.radius<=420))
  )
}

const slots = (s: Summary) => s.size + (s.basin ? extraSlots(s.size) : 0)
const bytes = (s: Summary) => (s.basin ? 10 : 8)
function valid(s: Summary) {
  if (
    !s ||
    s.protocol !== PROTOCOL ||
    !validAck(s.ack, s.tick) ||
    !ARMIES.includes(s.size) ||
    !Number.isSafeInteger(s.round) ||
    !Number.isSafeInteger(s.tick) ||
    s.tick < 0 ||
    s.tick > duration(s.size) * 60 ||
    (s.basin !== undefined && !validBasin(s.basin, s.size, s.tick)) ||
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
    if(record && (s.outcome===null || record.losses>4*s.size || (record.empty??0)>s.tick ||
      (record.breach?.at??0)>s.tick || (record.setback?.at??0)>s.tick))return false
    const q=s.basin?.teams[side].supply
    if(q && (q.at>s.tick || (q.change && q.change.at>s.tick) ||
      q.produced>Math.floor(s.tick*s.size*11/360000) ||
      (q.progress && s.reserves[side]===reserveSize(s.size)))) return false
    const h = s.heroes[side],
      c = s.chops[side]
    if (
      !fighter(h) ||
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
      e &&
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
  if(!b)return info
  const enemy=seat===0?1:0
  const teams:typeof b.teams=[...b.teams]
  const t=teams[enemy]
  teams[enemy]={...t,candidates:undefined,onlyHelper:undefined,focus:null,editing:-1,note:null,action:null,noteAt:0,commitAt:0,pending:undefined,
    maintenance:{available:false,auto:false,improve:false,paused:false,queue:{}},
    squads:t.squads.map(q=>q?{...q,landingTarget:undefined,landingSerial:undefined}:null)}
  let heroes=info.heroes
  const hidden=heroes[enemy]
  if(hidden.guide||hidden.failure){
    heroes=[...heroes]
    heroes[enemy]={...hidden,guide:undefined,failure:undefined}
  }
  return {...info, heroes, basin:{...b,teams}}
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
  const shared=heroes.some(h=>h.guide||h.failure)?undefined:json(heroes)
  if(!basin){
    const common=header+(shared??json(heroes))+tail
    return [prefix+json(ack)+common,prefix+json(guestAck)+common]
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
  const data = new ArrayBuffer(2 + meta.length + bytes(info) * 2 * slots(info))
  if (data.byteLength >= MAX_PACKET) throw new Error('Frame exceeds transport limit')
  const view = new DataView(data)
  view.setUint16(0, meta.length)
  new Uint8Array(data, 2, meta.length).set(meta)
  return {data, start:meta.length + 2}
}

// Two bytes encode the role and combat assignment including dispatch eligibility.
// Expansion slots are reserved up front so possession IDs stay stable.
function units(game:Battle,info:Summary,encoded?: string) {
  const {data,start}=header(info,encoded)
  const view=new DataView(data)
  let i=start
  for (const side of SIDES)
    for (const u of game.army.troops[side]) {
      view.setUint16(i, Math.max(0, Math.round(u.x * 4)))
      view.setUint16(i + 2, Math.max(0, Math.round(u.y * 4)))
      view.setInt8(i + 4, Math.round((u.dir / Math.PI) * 127))
      view.setUint8(i + 5, Math.ceil(u.hp))
      // Swings last at most 0.37s, leaving the high bit for a disabled vehicle.
      const offline = info.basin && machine(u.kind) && u.stun > 0.85
      view.setUint8(i + 6, Math.min(127, Math.round(u.swing * 255)) | (offline ? 128 : 0))
      view.setUint8(i + 7, (u.moving ? 128 : 0) | Math.round(u.hurt * 255))
      if (info.basin) {
        view.setUint8(i+8,kindIndex[u.kind]|(u.trained?128:0))
        view.setUint8(i+9,u.group|(u.hp&&reserved(game.basin!,u)?4:0)|(seniority(u)<<3)|((u.coveredUntil??0)>game.tick?32:0)|(u.recovering?64:0))
      }
      i += bytes(info)
    }
  return {data,start}
}

export function pack(game: Battle, seat:Side=0): ArrayBuffer {
  const info = game.summary()
  info.ack = game.seats[seat].ack
  return units(game,forSeat(info,seat)).data
}

export function packSeats(game:Battle):Pair<ArrayBuffer>{
  const info=game.summary()
  const [blue, red] = pairedHeaders(info, game.seats[1].ack)
  const host = units(game, info, blue)
  const guest = header(info, red)
  new Uint8Array(guest.data,guest.start).set(new Uint8Array(host.data,host.start))
  return [host.data,guest.data]
}

export function unpack(data: ArrayBuffer): Frame {
  if (data.byteLength < 3 || data.byteLength >= MAX_PACKET) throw new Error('Bad frame size')
  const view = new DataView(data)
  const length = view.getUint16(0)
  if (!length || length + 2 > data.byteLength) throw new Error('Bad frame size')
  const s: Summary = expand(JSON.parse(decode.decode(new Uint8Array(data, 2, length))))
  if (!valid(s) || data.byteLength !== length + 2 + bytes(s) * 2 * slots(s)) {
    throw new Error('Bad frame')
  }
  const armies: Pair<Unit[]> = [[], []]
  let i = length + 2
  for (const side of SIDES)
    for (let j = 0; j < slots(s); j++) {
      const flags = view.getUint8(i + 7)
      const job = s.basin ? view.getUint8(i + 8) : 0
      const kind = KINDS[job & 127]
      const duty = s.basin ? view.getUint8(i+9) : 0
      const group=duty&3
      if(duty>119||(duty&24)===24 || (group && !s.basin!.teams[side].squads[group-1]))throw new Error('Bad soldier assignment')
      if (!kind) throw new Error('Bad soldier type')
      armies[side].push({
        ...(s.basin ? { kind, group,veteran:(duty>>3)&3,covered:!!(duty&32),recovering:!!(duty&64),busy:!!(duty&4), trained: !!(job & 128) } : {}),
        x: view.getUint16(i) / 4,
        y: view.getUint16(i + 2) / 4,
        dir: (view.getInt8(i + 4) / 127) * Math.PI,
        hp: view.getUint8(i + 5),
        swing: (view.getUint8(i + 6) & 127) / 255,
        ...(view.getUint8(i + 6) & 128 ? { offline: true } : {}),
        hurt: (flags & 127) / 255,
        moving: !!(flags & 128),
      })
      i += bytes(s)
    }
  return { ...s, armies }
}
