import { restoreWorld, worldDelta } from './worldDelta'

export const MAX_WORLD_FRAME = 512 * 1024
const MAX_COMPRESSED = 128 * 1024
const MAX_PART = 48 * 1024
const HEADER = 12
// Only peers advertising worldDelta get the extra sequence and base fields.
// Sequence numbers are independent of simulation ticks (sync can repeat one).
const EXTENDED = 0x80000000
const HISTORY = 6 // four unacknowledged updates, the base and one spare

class History {
  protected recent = new Map<number, ArrayBuffer>()
  protected remember(id: number, data: ArrayBuffer) {
    this.recent.set(id, data)
    if (this.recent.size > HISTORY) this.recent.delete(this.recent.keys().next().value!)
  }
}

export class WorldWriter extends History {
  private index = new Uint32Array(65536)
  private sequence = 0
  private confirmed = 0

  seen(id: number) {
    if (id > this.confirmed && this.recent.has(id)) this.confirmed = id
  }

  async send(data: ArrayBuffer, publish: (parts: ArrayBuffer[]) => boolean) {
    const id = ++this.sequence
    const baseId = this.confirmed
    const base = this.recent.get(baseId)
    const parts = await compressWorld(data, id, base && { id: baseId, data: base, index: this.index })
    // Skipped frames must never become a dependency. If feedback stops,
    // the confirmed base ages out and we automatically send full snapshots.
    if (publish(parts)) this.remember(id, data)
  }
}

// Blob streams add a task on the rendering thread for each read. Feed the
// already resident snapshot straight into the codec, even on a busy canvas.
function source(bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) {
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : bytes)
      controller.close()
    },
  })
}

export async function compressWorld(data: ArrayBuffer, id = 0, base?: {id: number; data: ArrayBuffer; index: Uint32Array}): Promise<ArrayBuffer[]> {
  if (!data.byteLength || data.byteLength > MAX_WORLD_FRAME) throw new Error('Bad world size')
  const delta = base && worldDelta(base.data, data, base.index)
  const stream = source(delta ?? data).pipeThrough(new CompressionStream('deflate'))
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let length = 0
  for (;;) {
    const next = await reader.read()
    if (next.done) break
    chunks.push(next.value)
    length += next.value.length
  }
  const packed = new Uint8Array(length)
  let cursor = 0
  for (const chunk of chunks) {
    packed.set(chunk, cursor)
    cursor += chunk.length
  }
  if (packed.length > MAX_COMPRESSED && delta) return compressWorld(data, id)
  if (packed.length > MAX_COMPRESSED) throw new Error('World exceeds transport limit')
  const headerSize = id ? HEADER + 8 : HEADER
  const capacity = MAX_PART - headerSize
  const parts: ArrayBuffer[] = []
  for (let offset = 0; offset < packed.length; offset += capacity) {
    const payload = packed.subarray(offset, offset + capacity)
    const part = new ArrayBuffer(headerSize + payload.length)
    const header = new DataView(part)
    header.setUint32(0, (delta ?? data).byteLength | (id ? EXTENDED : 0))
    header.setUint32(4, packed.length)
    header.setUint32(8, offset)
    if (id) {
      header.setUint32(12, id)
      header.setUint32(16, delta ? base!.id : 0)
    }
    new Uint8Array(part, headerSize).set(payload)
    parts.push(part)
  }
  return parts
}

async function decompress(packed: Uint8Array<ArrayBuffer>, size: number) {
  const stream = source(packed).pipeThrough(new DecompressionStream('deflate'))
  const reader = stream.getReader()
  const result = new Uint8Array(size)
  let offset = 0
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    if (offset + chunk.value.length > size) {
      await reader.cancel()
      return
    }
    result.set(chunk.value, offset)
    offset += chunk.value.length
  }
  if (offset === size) return result.buffer
}

type Transfer = { packed: Uint8Array<ArrayBuffer>; size: number; offset: number; id: number; base: number }

export class WorldReader extends History {
  private partial?: Transfer
  private busy = false
  private queued?: { transfer: Transfer; resolve: (data?: ArrayBuffer) => void }

  idFor(data: ArrayBuffer) {
    for (const [id, snapshot] of this.recent) if (snapshot === data) return id
  }

  async read(part: ArrayBuffer): Promise<ArrayBuffer | undefined> {
    if (part.byteLength <= HEADER || part.byteLength > MAX_PART) return
    const header = new DataView(part)
    const extended = !!(header.getUint32(0) & EXTENDED)
    const headerSize = extended ? HEADER + 8 : HEADER
    if (part.byteLength <= headerSize) return
    const size = header.getUint32(0) & ~EXTENDED
    const total = header.getUint32(4)
    const offset = header.getUint32(8)
    const id = extended ? header.getUint32(12) : 0
    const base = extended ? header.getUint32(16) : 0
    const payload = new Uint8Array(part, headerSize)
    if (!size || size > MAX_WORLD_FRAME || !total || total > MAX_COMPRESSED ||
        (extended && id <= base) || payload.length !== Math.min(MAX_PART - headerSize, total - offset)) return
    if (!offset) this.partial = { packed: new Uint8Array(total), size, offset, id, base }
    const pending = this.partial
    if (!pending || pending.size !== size || pending.packed.length !== total ||
        pending.offset !== offset || pending.id !== id || pending.base !== base) return
    pending.packed.set(payload, offset)
    pending.offset += payload.length
    if (pending.offset < total) return
    this.partial = undefined
    // Bursts are common on Wi-Fi. Keep just the newest complete update while
    // decoding. It can only reference an already received, acknowledged base.
    if (this.busy) return new Promise(resolve => {
      this.queued?.resolve()
      this.queued = { transfer: pending, resolve }
    })
    return this.decode(pending)
  }

  private async decode({packed, size, id, base}: Transfer): Promise<ArrayBuffer | undefined> {
    this.busy = true
    try {
      const previous = this.recent.get(base)
      if (base && !previous) return
      const bytes = await decompress(packed, size)
      if (!bytes) return
      const data = previous ? restoreWorld(previous, bytes, MAX_WORLD_FRAME) : bytes
      if (id && data) this.remember(id, data)
      return data
    } catch {
      // Ignore a malformed stream. The next snapshot can be used immediately.
      return
    } finally {
      this.busy = false
      const next = this.queued
      this.queued = undefined
      if (next) void this.decode(next.transfer).then(next.resolve)
    }
  }
}
