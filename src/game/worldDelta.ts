// Diff the packed bytes, not the game objects. Variable-length numbers in the
// JSON header shift everything after them, including the binary soldier rows.
// Index potential long copies every four bytes. Include the end of the
// anchor so a repeated JSON key alone does not crowd out the right record.
const ANCHOR = 40
function bucket(view: DataView, i: number) {
  return (Math.imul(view.getUint32(i, true), 0x9e3779b1) ^
    Math.imul(view.getUint32(i + ANCHOR - 4, true), 0x846ca68b)) >>> 16
}

const offsets = [0, -1, 1, -2, 2]
function nearbyMatch(old: DataView, aligned: number, first: number, last: number) {
  for (const offset of offsets) {
    const at = aligned + offset
    if (at >= 0 && at + 8 <= old.byteLength &&
        old.getUint32(at) === first && old.getUint32(at + 4) === last) return at
  }
  return -1
}

// Expedition wire snapshots end in ten-byte soldier records. When their
// lengths match, use one plane per byte of the change from the acknowledged
// roster. Directions and coordinates cluster near zero while static fields
// become long zero runs. The ordinary patch still covers every JSON byte.
const ROW = 10
const ROSTER = 255 // ordinary copy lengths stop at 132 (code 252)
function rosterStart(view: DataView) {
  if (view.byteLength < 6) return -1
  const small = view.getUint16(0)
  const start = small ? small + 2 : view.getUint32(2) + 6
  const tail = view.byteLength - start
  return tail >= ROW && tail % ROW === 0 && view.getUint8(start - 1) === 125 ? start : -1
}

// A literal contains 1..128 new bytes. A copy contains a length and a signed
// 24-bit displacement into the base. Nearby matches often share displacement,
// which compresses well when we deflate the result.
export function worldDelta(base: ArrayBuffer, data: ArrayBuffer, index: Uint32Array) {
  const old = new DataView(base), next = new DataView(data)
  const a = new Uint8Array(base), b = new Uint8Array(data)
  const start = rosterStart(next), previous = rosterStart(old)
  const plane = start >= 0 && previous >= 0 && b.length - start === a.length - previous
  const end = plane ? start : b.length
  index.fill(0)
  for (let i = 0; i + ANCHOR <= (plane ? previous : a.length); i += 4) index[bucket(old, i)] = i + 1

  const patch = new Uint8Array(b.length)
  if (patch.length <= 4) return
  new DataView(patch.buffer).setUint32(0, b.length)
  let out = 4, literal = -1, shift = 0
  for (let i = 0; i < end;) {
    if (out + 4 >= patch.length) return
    // A changed coordinate often adds or removes a digit. Match locally
    // before looking elsewhere, even without an indexed anchor.
    let j = i + 8 <= end ? nearbyMatch(old, i + shift, next.getUint32(i), next.getUint32(i + 4)) : -1
    // Short copies from unrelated rows cost a different displacement per
    // key and lose alignment. Deflate compresses those literals better.
    const nearby = j >= 0
    if (!nearby && i + ANCHOR <= end) j = index[bucket(next, i)] - 1
    if (j >= 0) {
      let count = nearby ? 8 : 0
      while (count < 132 && i + count < end && b[i + count] === a[j + count]) count++
      if (nearby || count >= ANCHOR) {
        shift = j - i
        patch[out++] = 128 + count - 8
        patch[out++] = shift
        patch[out++] = shift >> 8
        patch[out++] = shift >> 16
        i += count
        literal = -1
        continue
      }
    }
    if (literal < 0 || patch[literal] === 127) literal = out++
    else patch[literal]++
    patch[out++] = b[i++]
  }
  // If very little matched, send a normal self-contained update instead.
  if (out >= end * 0.8) return
  if (plane) {
    patch[out++] = ROSTER
    for (let col = 0; col < ROW; col++) {
      for (let i = col; i < b.length - start; i += ROW)
        patch[out++] = b[start + i] - a[previous + i]
    }
  }
  return patch.subarray(0, out)
}

export function restoreWorld(base: ArrayBuffer, patch: ArrayBuffer, limit: number) {
  if (patch.byteLength < 4) return
  const size = new DataView(patch).getUint32(0)
  if (!size || size > limit) return
  const old = new Uint8Array(base), bytes = new Uint8Array(patch), result = new Uint8Array(size)
  let out = 0
  for (let i = 4; i < bytes.length;) {
    const code = bytes[i++]
    if (code === ROSTER) {
      const previous = rosterStart(new DataView(base))
      const tail = size - out
      if (previous < 0 || out !== rosterStart(new DataView(result.buffer)) ||
          base.byteLength - previous !== tail || bytes.length - i !== tail) return
      for (let col = 0; col < ROW; col++) {
        for (let j = col; j < tail; j += ROW) result[out + j] = old[previous + j] + bytes[i++]
      }
      return result.buffer
    }
    const count = code < 128 ? code + 1 : code - 128 + 8
    if (out + count > size) return
    if (code < 128) {
      if (i + count > bytes.length) return
      result.set(bytes.subarray(i, i + count), out)
      i += count
    } else {
      if (i + 3 > bytes.length) return
      const distance = bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 24 >> 8)
      const start = out + distance
      if (start < 0 || start + count > old.length) return
      result.set(old.subarray(start, start + count), out)
      i += 3
    }
    out += count
  }
  if (out === size) return result.buffer
}
