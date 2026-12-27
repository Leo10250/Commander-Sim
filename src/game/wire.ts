import { ARMIES, CAMP_HP, HERO_HP, ORDERS, SIDES, WAVE_PERIOD, clamp, reserveSize,
  type Fighter, type Frame, type Input, type Pair, type Summary, type Unit } from './model'
import type { Battle } from './battle'

const encode = new TextEncoder()
const decode = new TextDecoder()

// Numeric input bounds and edge masking are applied even in a private room.
// Never use a peer-provided position, hit result or timer as a guest command.
export function cleanInput(v: Partial<Input> | null | undefined): Input | null {
  if (!v || !Number.isFinite(v.dx) || !Number.isFinite(v.dy)) return null
  const dx = clamp(v.dx!, -1, 1), dy = clamp(v.dy!, -1, 1)
  return {
    dx, dy, aim: Number.isFinite(v.aim) ? clamp(v.aim!, -Math.PI, Math.PI) : null,
    held: typeof v.held === 'number' ? v.held & 3 : 0,
    press: typeof v.press === 'number' ? v.press & 63 : 0, auto: v.auto === true,
    order: v.order && ORDERS.includes(v.order) ? v.order : undefined,
  }
}

function fighter(h: Fighter) {
  return !!h && typeof h.act === 'string' && ORDERS.includes(h.order) && Number.isSafeInteger(h.orderTick) &&
    (h.order === 'hold' ? !!h.post && Number.isFinite(h.post.x) && Number.isFinite(h.post.y) : h.post === null) &&
    [h.x,h.y,h.dir,h.time,h.hp,h.stamina,h.bash,h.dash,h.rush,h.horn,h.back,
      h.slot,h.hurt,h.buff,h.kills,h.downs,h.invuln,h.chain].every(Number.isFinite) &&
    h.hp >= 0 && h.hp <= HERO_HP
}

function valid(s: Summary) {
  if (!s || !ARMIES.includes(s.size) || !Number.isSafeInteger(s.round) ||
      !Number.isSafeInteger(s.tick) || s.tick < 0 || s.tick > 36000 ||
      ![s.heroes,s.chops,s.camps,s.count,s.reserves,s.wave,s.exposed].every(a => Array.isArray(a) && a.length === 2) ||
      !Array.isArray(s.fx) || s.fx.length > 96 || ![null,'draw',0,1].includes(s.outcome)) return false
  for (const side of SIDES) {
    const h = s.heroes[side], c = s.chops[side]
    if (!fighter(h) || h.side !== side ||
        !Number.isInteger(s.count[side]) || s.count[side]<0 || s.count[side]>s.size ||
        !Number.isInteger(s.reserves[side]) || s.reserves[side]<0 || s.reserves[side]>reserveSize(s.size) ||
        !Number.isFinite(s.wave[side]) || s.wave[side]<0 || s.wave[side]>WAVE_PERIOD ||
        !Number.isFinite(s.camps[side]) || s.camps[side] < 0 || s.camps[side] > CAMP_HP) return false
    if (c !== null && (!c || !Number.isInteger(c.slot) || c.slot < 0 || c.slot >= s.size ||
        !Number.isFinite(c.dir) || !Number.isFinite(c.time))) return false
  }
  return s.fx.every(e => e && SIDES.includes(e.side) && typeof e.kind === 'string' &&
    [e.x,e.y,e.dir,e.amount].every(Number.isFinite))
}

// Each update is self-contained. Infantry slots use 8 bytes, so a 500-soldier
// snapshot is well below the SCTP message size even with both heroes and cues.
export function pack(game: Battle): ArrayBuffer {
  const info = game.summary()
  const meta = encode.encode(JSON.stringify(info, (_k, v) =>
    typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v))
  const data = new ArrayBuffer(2 + meta.length + 16 * info.size)
  const view = new DataView(data)
  view.setUint16(0, meta.length)
  new Uint8Array(data, 2, meta.length).set(meta)
  let i = meta.length + 2
  for (const side of SIDES) for (const u of game.army.troops[side]) {
    view.setUint16(i, Math.max(0, Math.round(u.x * 4)))
    view.setUint16(i + 2, Math.max(0, Math.round(u.y * 4)))
    view.setInt8(i + 4, Math.round(u.dir / Math.PI * 127))
    view.setUint8(i + 5, Math.ceil(u.hp))
    view.setUint8(i + 6, Math.round(u.swing * 255))
    view.setUint8(i + 7, (u.moving ? 128 : 0) | Math.round(u.hurt * 255))
    i += 8
  }
  return data
}

export function unpack(data: ArrayBuffer): Frame {
  if (data.byteLength < 3 || data.byteLength > 32768) throw new Error('Bad frame size')
  const view = new DataView(data)
  const length = view.getUint16(0)
  const s: Summary = JSON.parse(decode.decode(new Uint8Array(data, 2, length)))
  if (!valid(s) || data.byteLength !== length + 2 + 16 * s.size) {
    throw new Error('Bad frame')
  }
  const armies: Pair<Unit[]> = [[], []]
  let i = length + 2
  for (const side of SIDES) for (let j = 0; j < s.size; j++) {
    const flags = view.getUint8(i + 7)
    armies[side].push({
      x: view.getUint16(i) / 4, y: view.getUint16(i + 2) / 4,
      dir: view.getInt8(i + 4) / 127 * Math.PI, hp: view.getUint8(i + 5),
      swing: view.getUint8(i + 6) / 255, hurt: (flags & 127) / 255, moving: !!(flags & 128),
    })
    i += 8
  }
  return { ...s, armies }
}
