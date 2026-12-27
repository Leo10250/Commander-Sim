import { ARMIES, ORDERS, SIDES, clamp, type Frame, type Input, type Pair, type Summary, type Unit } from './model'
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
    held: Number(v.held) & 3, press: Number(v.press) & 63, auto: v.auto === true,
    order: v.order && ORDERS.includes(v.order) ? v.order : undefined,
  }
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
    view.setUint8(i + 5, u.hp)
    view.setUint8(i + 6, Math.round(u.swing * 255))
    view.setUint8(i + 7, (u.moving ? 128 : 0) | Math.round(u.hurt * 255))
    i += 8
  }
  return data
}

export function unpack(data: ArrayBuffer): Frame {
  const view = new DataView(data)
  const length = view.getUint16(0)
  const s: Summary = JSON.parse(decode.decode(new Uint8Array(data, 2, length)))
  if (!ARMIES.includes(s.size) || !Array.isArray(s.heroes) || s.heroes.length !== 2 ||
      !Array.isArray(s.fx) || data.byteLength !== length + 2 + 16 * s.size) {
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
