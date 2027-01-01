import { campaignSite } from './hosting'
import type { SaveScope } from './game/campaignSave'
import type { Kingdoms } from './game/model'

export type SaveInfo = {
  id: string
  savedAt: number
  tick: number
  era: number
  towns: number
  home?: string
  story?: string
  manual: boolean
  trial?: string
  expedition?: 'shared' | Kingdoms
}

export class SaveError extends Error {
  constructor(readonly code: 'protected' | 'conflict' | 'unavailable' | 'quota' | 'corrupt' | 'interrupted') {
    super(code)
  }
}

type Head = {
  revision: number
  slot: 0 | 1
  info: SaveInfo
  previous?: SaveInfo
}

function valid(info: SaveInfo | undefined, scope: SaveScope): info is SaveInfo {
  return !!info && typeof info.id === 'string' && !!info.id && typeof info.manual === 'boolean' &&
    (scope === 'solo' ? info.expedition === undefined : info.trial === undefined &&
      (info.expedition === 'shared' || info.expedition === 'peace' || info.expedition === 'war')) &&
    [info.savedAt, info.tick, info.era, info.towns].every(n => Number.isSafeInteger(n) && n >= 0) &&
    [info.home, info.story, info.trial].every(s => s === undefined || typeof s === 'string')
}

const table = 'campaign'

// Pages previews share an origin with the main game and its older releases.
function databaseName(scope: SaveScope) {
  const name = scope === 'solo' ? 'commander-sim' : 'commander-sim:expedition'
  const page = globalThis.location
  const root = campaignSite.pagesRoot + 'branches/'
  if (page?.origin !== campaignSite.pagesOrigin || !page.pathname.startsWith(root)) return name
  const branch = /^([^/]+)\/(?:index\.html)?$/.exec(page.pathname.slice(root.length))?.[1]
  return branch ? name + ':branch:' + branch : name
}

function connect(scope: SaveScope) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName(scope), 1)
    request.onupgradeneeded = () => request.result.createObjectStore(table)
    request.onerror = () => reject(request.error)
    request.onblocked = () => {
      request.onsuccess = () => request.result.close()
      reject(new SaveError('unavailable'))
    }
    request.onsuccess = () => resolve(request.result)
  })
}

// Keep the header small so the title screen never has to load a world.
// All requests are issued inside the transaction. Only report success
// after the new bytes and the pointer to them have committed together.
async function access<T>(scope: SaveScope, mode: IDBTransactionMode, run: (store: IDBObjectStore, head?: Head) => T) {
  let db: IDBDatabase | undefined
  try {
    db = await connect(scope)
    const tx = db.transaction(table, mode, { durability: 'strict' })
    return await new Promise<T>((resolve, reject) => {
      let result: T
      tx.oncomplete = () => resolve(result)
      tx.onabort = () => reject(tx.error)
      const store = tx.objectStore(table)
      const header = store.get('head')
      header.onsuccess = () => {
        try {
          const head: Head | undefined = header.result
          if (head !== undefined && (!head || (head.slot !== 0 && head.slot !== 1) ||
              !Number.isSafeInteger(head.revision) || head.revision < 1)) throw new SaveError('corrupt')
          result = run(store, head)
        } catch (error) {
          tx.abort()
          reject(error)
        }
      }
    })
  } catch (error) {
    if (error instanceof SaveError) throw error
    throw new SaveError(error instanceof DOMException && error.name === 'QuotaExceededError' ? 'quota' : 'unavailable')
  } finally {
    db?.close()
  }
}

export class CampaignStore {
  private seen?: number
  private recovery?: number
  constructor(private readonly scope: SaveScope = 'solo') {}

  async latest(): Promise<SaveInfo | undefined> {
    const head = await access(this.scope, 'readonly', (_, h) => h)
    this.seen = head?.revision ?? 0
    this.recovery = undefined
    if (!head || valid(head.info, this.scope)) return head?.info
    if (valid(head.previous, this.scope)) {
      this.recovery = head.revision
      return head.previous
    }
    this.seen = undefined
    throw new SaveError('corrupt')
  }

  // A download must describe exactly the slot shown, including after recovery.
  // Never advance the caller's revision merely because the player exported it.
  backup() {
    return this.read(this.recovery !== undefined, true)
  }

  async read(previous = false, backup = false): Promise<{info: SaveInfo; data: ArrayBuffer} | undefined> {
    const saved = await access(this.scope, 'readonly', (store, head) => {
      if (!head || (previous && !head.previous)) return
      // Decoding happens outside IndexedDB. Another tab may already have
      // replaced the damaged slot while our first worker was reading it.
      if ((previous || backup || this.scope === 'expedition') && head.revision !== this.seen) throw new SaveError('conflict')
      const info = previous ? head.previous : head.info
      if (!valid(info, this.scope)) throw new SaveError('corrupt')
      const bytes = store.get(previous ? 1 - head.slot : head.slot)
      return { info, bytes, revision: head.revision }
    })
    if (!saved) return
    const data = saved.bytes.result
    if (!(data instanceof ArrayBuffer) || !data.byteLength) throw new SaveError('corrupt')
    if (!backup) {
      this.seen = saved.revision
      this.recovery = previous ? saved.revision : undefined
    }
    return { info: saved.info, data }
  }

  async write(info: SaveInfo, data: ArrayBuffer, importing = false): Promise<void> {
    if (!valid(info, this.scope) || !(data instanceof ArrayBuffer) || !data.byteLength) throw new SaveError('corrupt')
    const revision = await access(this.scope, 'readwrite', (store, head) => {
      const before = head?.revision ?? 0
      const recovering = this.recovery === before
      const current = recovering ? head?.previous : head?.info
      if (head && !info.manual && current?.id !== info.id) throw new SaveError('protected')
      // An unavailable title-screen lookup must never give a later write
      // permission to replace a kingdom the player hasn't seen.
      if ((this.seen ?? 0) !== before) throw new SaveError('conflict')
      // The king can change orders and gear while the simulation is paused.
      if (current?.id === info.id && (current.tick > info.tick ||
          current.tick === info.tick && current.savedAt > info.savedAt)) throw new SaveError('conflict')

      // On recovery replace the damaged copy, never the last readable one.
      const slot = head && recovering ? head.slot : head?.slot === 0 ? 1 : 0
      // Keep the original until the first successful save of the imported run.
      const previous = valid(current, this.scope) && (importing || current.id === info.id) ? current : undefined
      const next: Head = { slot, revision: before + 1, info, previous }
      store.put(data, slot)
      if (head && !previous) store.delete(1 - slot)
      store.put(next, 'head')
      return next.revision
    })
    this.seen = revision
    this.recovery = undefined
  }
}
