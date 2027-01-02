import type { Graph } from './campaignGraph'
import type { ClientMemory } from './campaignSave'

// Only file imports are untrusted. Do not impose a new size limit on an
// existing on-device kingdom. A typical checkpoint is ~120 KiB / 1 MiB raw.
export const MAX_BACKUP_BYTES = 8 * 1024 * 1024

function invalid(): never {
  throw new Error('Invalid campaign backup')
}

export async function readBackup(stream: ReadableStream<Uint8Array>) {
  let remaining = 24 * 1024 * 1024
  const bounded = stream.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      remaining -= chunk.byteLength
      if (remaining < 0) invalid()
      controller.enqueue(chunk)
    },
  }))
  const raw = await new Response(bounded).text()
  // The game's JSON contains plain names and multiline journal entries.
  // Reject markup, escaped quotes, Unicode escapes and injected object keys.
  if (/[<>]|\\(?![nrt])|"(__proto__|constructor|prototype)"\s*:/.test(raw)) invalid()
  return JSON.parse(raw)
}

// A sparse list can declare far more memory than the file itself occupies.
// Check sizes and row shapes before the graph reader can allocate any objects.
export function checkBackupGraph(graph: Graph) {
  if (!Array.isArray(graph?.rows) || graph.rows.length > 160_000) invalid()
  let remaining = 2_000_000
  for (const row of graph.rows) {
    if (!Array.isArray(row) || row.length !== 3) invalid()
    const [anchor, kind, values] = row
    if (!Number.isInteger(anchor) || typeof kind !== 'string' || !Array.isArray(values)) invalid()
    if (kind === 'list') {
      const size = values[1]
      if (values[0] !== 'length' || typeof size !== 'number' || !Number.isSafeInteger(size) ||
          size < 0 || (remaining -= size) < 0) invalid()
      for (let i = 2; i < values.length; i += 2) {
        const key = values[i]
        if (typeof key !== 'string' || !/^(0|[1-9]\d*)$/.test(key) || Number(key) >= size) invalid()
      }
    }
    if (kind !== 'set' && kind !== 'weakSet' && !kind.startsWith('data') && values.length % 2) invalid()
  }
}

// These records are assigned to live client instances on Continue. Allow
// missing fields from older releases, but never let a file replace methods.
function fields(record: object, names: string[]) {
  if (!record || Object.getPrototypeOf(record) !== Object.prototype ||
      Object.keys(record).some(key => !names.includes(key))) invalid()
}

export function checkBackupClient({intel, feed, journal}: ClientMemory) {
  fields(intel, ['sites', 'wild', 'posts', 'towns', 'lastSeed', 'round'])
  fields(feed, ['entries', 'pending', 'side', 'sideUntil', 'round', 'tick', 'remaining', 'last', 'interrupted', 'trips', 'routine', 'teachers'])
  for (const [key, value] of Object.entries(intel)) {
    if (!['lastSeed', 'round'].includes(key) && !Array.isArray(value)) invalid()
  }
  for (const [key, value] of Object.entries(feed)) {
    if (key === 'trips' && !(value instanceof Set)) invalid()
    if (key === 'sideUntil' && !Number.isFinite(value)) invalid()
    if (['entries', 'pending', 'side'].includes(key) &&
        (!Array.isArray(value) || value.some(entry => typeof entry?.kind !== 'string'))) invalid()
  }
  if (journal !== undefined) {
    fields(journal, ['tracker', 'read', 'readAt', 'readRumor', 'readShrines', 'readWorkshops', 'bannerAt'])
    fields(journal.tracker, ['home', 'defense', 'returnTo', 'contract', 'lastReport', 'raidShown', 'lastOffensive',
      'memorialShown', 'pin', 'recover'])
    const pin = Reflect.get(journal.tracker, 'pin')
    if (pin?.target !== undefined && typeof pin.target !== 'string') invalid()
  }
}
