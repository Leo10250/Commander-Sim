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
  type Frame,
  type Input,
  type Pair,
  type Summary,
  type Unit,
} from './model'
import type { Battle } from './battle'
import { ACTIONS, isProject, KINDS, WEAPONS, duration, extraSlots, kindIndex, machine } from './content'
import { MAX_BUILDINGS, MAX_PACKET, validBasin } from './validate'

const encode = new TextEncoder()
const decode = new TextDecoder()

// Numeric input bounds and edge masking are applied even in a private room.
// Never use a peer-provided position, hit result or timer as a guest command.
export function cleanInput(v: Partial<Input> | null | undefined): Input | null {
  if (!v || !Number.isFinite(v.dx) || !Number.isFinite(v.dy)) return null
  const dx = clamp(v.dx!, -1, 1),
    dy = clamp(v.dy!, -1, 1)
  if (v.edit!==undefined && (!Number.isInteger(v.edit)|| v.edit < -1 || v.edit >= MAX_BUILDINGS || v.interact || v.project)) return null
  const project = v.project
  const expect = v.expect
  if (project !== undefined && (!project || !isProject(project.action) || !Number.isInteger(project.target) ||
      project.target < -1 || project.target > 9 || v.interact)) return null
  if (expect !== undefined && (!expect || !v.interact || !ACTIONS.includes(expect.action) ||
      (expect.replaces!==undefined && (!Number.isInteger(expect.replaces)||expect.replaces < 0 || expect.replaces>=MAX_BUILDINGS)) ||
      !Number.isInteger(expect.target) || expect.target < -1 || expect.target > 10000)) return null
  const point = v.dispatch
  const dispatch =
    point === true
      ? true
      : point && Number.isFinite(point.x) && Number.isFinite(point.y)
        ? { x: clamp(point.x, 34, FIELD.width - 34), y: clamp(point.y, 34, FIELD.height - 34) }
        : undefined
  return {
    ...(v.squadOrder && ORDERS.includes(v.squadOrder) ? { squadOrder: v.squadOrder } : {}),
    ...(project ? {project: {action:project.action,target:project.target}} : {}),
    ...(v.edit!==undefined ? {edit:v.edit} : {}),
    ...(expect ? {expect: {action:expect.action,target:expect.target,...(expect.replaces!==undefined?{replaces:expect.replaces}:{})}} : {}),
    ...(v.pin === true ? { pin: true } : {}),
    ...(v.interact === true ? { interact: true } : {}),
    ...(dispatch ? { dispatch } : {}),
    dx,
    dy,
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
    (h.kind === undefined || KINDS.includes(h.kind))
  )
}

const slots = (s: Summary) => s.size + (s.basin ? extraSlots(s.size) : 0)
const bytes = (s: Summary) => (s.basin ? 9 : 8)
function valid(s: Summary) {
  if (
    !s ||
    !ARMIES.includes(s.size) ||
    !Number.isSafeInteger(s.round) ||
    !Number.isSafeInteger(s.tick) ||
    s.tick < 0 ||
    s.tick > duration(s.size) * 60 ||
    (s.basin !== undefined && !validBasin(s.basin, s.size)) ||
    ![s.heroes, s.chops, s.camps, s.count, s.reserves, s.wave, s.exposed].every(
      (a) => Array.isArray(a) && a.length === 2,
    ) ||
    !Array.isArray(s.fx) ||
    s.fx.length > 96 ||
    ![null, 'draw', 0, 1].includes(s.outcome)
  )
    return false
  for (const side of SIDES) {
    const q=s.basin?.teams[side].supply
    if(q && (q.at>s.tick || (q.change && q.change.at>s.tick) ||
      q.produced>Math.floor(s.tick*s.size*11/360000) ||
      (q.progress && s.reserves[side]===reserveSize(s.size)))) return false
    const h = s.heroes[side],
      c = s.chops[side]
    if (
      !fighter(h) ||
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
      [e.x, e.y, e.dir, e.amount].every(Number.isFinite),
  )
}

// The extra byte in a Basin match identifies a soldier's role and squad.
// Expansion slots are reserved up front so possession IDs stay stable.
export function pack(game: Battle): ArrayBuffer {
  const info = game.summary()
  const meta = encode.encode(
    JSON.stringify(info, (_k, v) =>
      typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v,
    ),
  )
  const data = new ArrayBuffer(2 + meta.length + bytes(info) * 2 * slots(info))
  if (data.byteLength > MAX_PACKET) throw new Error('Frame exceeds transport limit')
  const view = new DataView(data)
  view.setUint16(0, meta.length)
  new Uint8Array(data, 2, meta.length).set(meta)
  let i = meta.length + 2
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
      if (info.basin) view.setUint8(i + 8, kindIndex[u.kind] | (u.detached ? 64 : 0) | (u.trained ? 128 : 0))
      i += bytes(info)
    }
  return data
}

export function unpack(data: ArrayBuffer): Frame {
  if (data.byteLength < 3 || data.byteLength > MAX_PACKET) throw new Error('Bad frame size')
  const view = new DataView(data)
  const length = view.getUint16(0)
  if (!length || length + 2 > data.byteLength) throw new Error('Bad frame size')
  const s: Summary = JSON.parse(decode.decode(new Uint8Array(data, 2, length)))
  if (!valid(s) || data.byteLength !== length + 2 + bytes(s) * 2 * slots(s)) {
    throw new Error('Bad frame')
  }
  const armies: Pair<Unit[]> = [[], []]
  let i = length + 2
  for (const side of SIDES)
    for (let j = 0; j < slots(s); j++) {
      const flags = view.getUint8(i + 7)
      const job = s.basin ? view.getUint8(i + 8) : 0
      const kind = KINDS[job & 63]
      if (!kind) throw new Error('Bad soldier type')
      armies[side].push({
        ...(s.basin ? { kind, detached: !!(job & 64), trained: !!(job & 128) } : {}),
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
