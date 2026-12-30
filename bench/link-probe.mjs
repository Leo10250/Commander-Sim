// Installed by Playwright before PeerJS in *both* local browsers. Nothing
// from this module is imported by the game. Use one wall clock across
// processes and never write room identifiers, session tokens or ICE addresses.
export function installLink({ host, seed, obsolete, sail, dense }) {
  if (location.hostname !== '127.0.0.1') return
  const now = () => performance.timeOrigin + performance.now()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  const p = (window.linkProbe = {
    tx: [],
    rx: [],
    frames: [],
    rendered: [],
    changes: [],
    inputs: [],
    events: [],
    lifecycle: [],
    edges: [],
    receipts: [],
    wrongSeat: 0,
    skew: 0,
    dropEvery: 0,
    reorder: false,
    duplicate: false,
    version: 0,
    crossings: [],
    countdown: false,
  })
  const meta = (data) => JSON.parse(decoder.decode(new Uint8Array(data, 2, new DataView(data).getUint16(0))))
  // Non-cryptographic integrity check for the exact guest packet leaving the
  // worker, including the guest's private projection and every packed unit.
  const signature = (data) => {
    let sum = 0
    for (const b of new Uint8Array(data)) sum = (Math.imul(sum, 31) + b) | 0
    return sum
  }
  // Compare both worker outputs without counting legitimate private fields
  // as desyncs. The soldier tail is checked separately, byte for byte.
  const shared = (f) => {
    delete f.ack
    for(const h of f.heroes){delete h.guide;delete h.failure}
    for (const team of f.basin?.teams || []) {
      for (const k of ['onlyHelper', 'candidates', 'focus', 'editing', 'note', 'action', 'noteAt', 'commitAt', 'maintenance', 'pending'])
        delete team[k]
      for (const q of team.squads)
        if (q) {
          delete q.landingTarget
          delete q.landingSerial
        }
    }
    return JSON.stringify(f)
  }
  const paired = ([left, right]) => {
    if (shared(meta(left)) !== shared(meta(right))) return false
    const units = (d) => new Uint8Array(d, 2 + new DataView(d).getUint16(0))
    const a = units(left),
      b = units(right)
    return a.length === b.length && a.every((v, i) => v === b[i])
  }
  let dc,
    current,
    publishing,
    held,
    n = 0
  const read = (data, at) => {
    const f = meta(data)
    const row = {
      at,
      round: f.round,
      tick: f.tick,
      sum: signature(data),
      bytes: data.byteLength,
      queue: dc?.bufferedAmount || 0,
      outcome: f.outcome,
    }
    current = row
    p.frames.push(row)
    if (f.ack && (p.receipts.at(-1)?.id !== f.ack.last || p.receipts.at(-1)?.request !== f.ack.request))
      p.receipts.push({
        at,
        tick: f.tick,
        round: f.round,
        id: f.ack.last,
        recent: f.ack.recent,
        request: f.ack.request,
      })
    p.last = {
      tick: f.tick,
      round: f.round,
      outcome: f.outcome,
      at,
      count: f.count,
      size: f.size,
      growth: f.growth,
      reserves: f.reserves,
      muster: f.growth && f.basin.teams.map(t => ({
        entered:t.muster.entered, paid:t.muster.paid, losses:t.muster.losses, produced:t.supply.produced,
      })),
      heroes: f.heroes.map((h) => ({
        x: h.x,
        y: h.y,
        moving: h.moving,
        act: h.act,
        slot: h.slot,
        order: h.order,
        hp: h.hp,
      })),
      pin: !!f.basin?.teams[1].pin,
    }
    if (dense && !p.opening && f.basin) {
      p.opening = {
        tick: f.tick,
        count: f.count,
        squads: f.basin.teams.reduce((n, t) => n + t.squads.filter(Boolean).length, 0),
        buildings: f.basin.buildings.length,
        creatures: f.basin.creatures.length,
        event: f.basin.event?.name,
      }
    }
    if (sail && f.basin) {
      const t = f.basin.teams[1]
      const q = t.squads[0]
      // Probe raw worker messages. Both row encodings put the owner
      // fourth. Guard the layout with the site name, even on reconnect.
      const pier = f.basin.sites[3]
      if ((f.rows ? pier[2] : pier.name) !== 'ferry') throw Error('Ferry field changed')
      const boat = {
        owner: f.rows ? pier[3] : pier.owner,
        group: t.sailing,
        loading: t.ferry,
        parties: t.squads.filter(Boolean).length,
        mission: q?.mission,
        serial: q?.landingSerial,
        post: q?.landingTarget,
        destination: q?.post,
        after: q?.postSerial,
        ordered: q?.ordered,
        start: q?.start,
        left: q?.left,
        x: q?.center.x,
      }
      p.last.boat = boat
      const prev = p.crossings.at(-1)
      if (!prev || prev.owner !== boat.owner || prev.ordered !== boat.ordered ||
          prev.group !== boat.group || !!prev.loading !== !!boat.loading || prev.mission !== boat.mission)
        p.crossings.push({ at, tick: f.tick, ...boat })
    }
    return row
  }
  if (host) {
    const post = Worker.prototype.postMessage
    // Install before main.ts assigns onmessage. Attaching in postMessage
    // would miss Room.send's synchronous bufferedAmount check.
    window.Worker = new Proxy(Worker, {
      construct(target, args) {
        const worker = new target(...args)
        worker.addEventListener('message', ({ data }) => {
          if (!Array.isArray(data) || !(data[1] instanceof ArrayBuffer)) return
          publishing = read(data[1], now())
          if (!paired(data)) p.wrongSeat++
        })
        return worker
      },
    })
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message.type === 'start' && message.scenario) {
        message = { ...message, scenario: { ...message.scenario, seed } }
      }
      const cmd = message.cmd ?? message.packet?.cmd
      if (message.type === 'input' && message.side === 1 && (cmd?.pin || cmd?.order || cmd?.press))
        p.inputs.push([now(), cmd.order || (cmd.pin ? 'pin' : 'press')])
      return post.call(this, message, ...rest)
    }
  }
  const bind = (channel) => {
    if (channel.label !== 'alder') return
    channel.addEventListener('open', () => {
      // A wrong-version or occupied-seat check opens a second channel
      // briefly. Keep measuring the queue of the player still in the room.
      if (dc?.readyState !== 'open') dc = channel
      p.events.push([now(), 'open'])
    })
    channel.addEventListener('close', () => p.events.push([now(), 'close']))
    channel.addEventListener(
      'message',
      ({ data }) => {
        const at = now()
        if (typeof data === 'string') {
          const msg = JSON.parse(data)
          p.rx.push([at, msg.type, encoder.encode(data).length, msg.type === 'pong' ? msg.at : undefined])
        } else if (data instanceof ArrayBuffer) {
          read(data, at)
          p.rx.push([at, 'frame', data.byteLength])
        }
      },
      true,
    )
  }
  const PC = window.RTCPeerConnection
  window.RTCPeerConnection = new Proxy(PC, {
    construct(target, args) {
      // PeerJS's module-level feature probe constructs (then immediately
      // closes) a PC using its built-in servers. Keep it offline too.
      const external = args[0]?.iceServers?.length
      if (external) args[0] = { ...args[0], iceServers: [] }
      const pc = new target(...args)
      if (external)
        pc.setLocalDescription = () => {
          throw Error('Expected loopback signaling with no STUN/TURN')
        }
      pc.addEventListener('datachannel', (e) => bind(e.channel))
      return pc
    },
  })
  const open = PC.prototype.createDataChannel
  PC.prototype.createDataChannel = function (...args) {
    const dc = open.apply(this, args)
    bind(dc)
    return dc
  }
  const send = RTCDataChannel.prototype.send
  // These faults operate *above* SCTP. Real transport loss and throttling
  // are applied separately with a global Chrome P2P network rule.
  RTCDataChannel.prototype.send = function (data) {
    if (this.label !== 'alder') return send.call(this, data)
    const at = now()
    if (data instanceof ArrayBuffer) {
      dc = this
      if (publishing && publishing.sum === signature(data)) {
        publishing.sent ??= at
        if (p.dropEvery && publishing.outcome === null && ++n % p.dropEvery === 0) {
          publishing.dropped = true
          return
        }
      }
      p.tx.push([at, 'frame', data.byteLength])
      send.call(this, data)
      if (publishing) publishing.afterSend = this.bufferedAmount
      return
    }
    const msg = JSON.parse(data)
    if (msg.type === 'hello') {
      p.version = msg.v
      if (obsolete) data = JSON.stringify({ ...msg, v: msg.v - 1 })
    }
    const transmit = (payload, type) => {
      if (this.readyState !== 'open') return
      p.tx.push([now(), type, encoder.encode(payload).length])
      send.call(this, payload)
    }
    if (msg.type === 'input') {
      if (msg.cmd.order || msg.cmd.pin)
        p.edges.push({
          at,
          id: msg.id,
          round: msg.round,
          life: msg.life,
          sample: msg.sample,
          action: msg.cmd.order || 'pin',
          retry: !!msg.retry,
        })
      if (sail && msg.cmd.dispatch) {
        p.edges.push({at, id:msg.id, round:msg.round, action:'dispatch', retry:!!msg.retry})
        if (p.dropDispatch) {
          p.dropDispatch = false
          p.events.push([at,'lostDispatch',msg.id])
          return
        }
        if (p.copyDispatch) {
          p.copyDispatch = false
          setTimeout(() => transmit(data,'duplicateDispatch'),140)
        }
      }
      if (msg.cmd.pin) p.savedPin = data
      if (p.lose && msg.cmd.pin) {
        p.lose = false
        p.events.push([at, 'lostPin'])
        return
      }
      if (p.duplicate && msg.cmd.pin) {
        p.duplicate = false
        setTimeout(() => transmit(data, 'duplicate'), 150)
      }
      if (p.reorder && msg.cmd.order === 'hold' && !held) {
        held = data
        return
      }
      if (held && msg.cmd.order === 'charge') {
        const delayed = held
        p.reorder = false
        held = null
        // Allow a gap acknowledgement and a retry window before the
        // original Hold arrives behind its successor.
        setTimeout(() => transmit(delayed, 'late'), 360)
      }
    }
    transmit(data, msg.type)
  }
  p.replay = (data) => send.call(dc, data)
  for (const name of ['freeze', 'resume', 'visibilitychange'])
    document.addEventListener(name, () => p.lifecycle.push([now(), name, document.visibilityState]))
  addEventListener(
    'keydown',
    (e) => {
      if (e.code === 'Digit4' && !e.repeat) p.inputs.push([now(), 'key'])
    },
    true,
  )
  let prev
  const paint = () => {
    if (current && document.querySelector('#app')?.dataset.stage === 'game') {
      const at = now()
      p.rendered.push([at, current.at])
      if (!p.countdown && document.querySelector('#count:not([hidden])')) p.countdown = true
      if (current !== prev) {
        prev = current
        // A packet may arrive before the scene is ready on reload. Record
        // the first frame opportunity with the matching visible HUD.
        const timer = document.querySelector('.timer')?.textContent
        const counts = [...document.querySelectorAll('.team .count')].map((el) => Number(el.textContent))
        const pin = document.querySelector('[data-act=pin]')?.getAttribute('aria-pressed') === 'true'
        const order = document.querySelector('[data-order][aria-pressed=true]')?.dataset.order
        const wanted = p.last.size ? p.last.count : p.last.heroes.map((h) => Math.ceil(h.hp))
        const match =
          timer &&
          wanted.every((v, i) => counts[i] === v) &&
          (!p.last.size || (order === p.last.heroes[host ? 0 : 1].order && (host || pin === p.last.pin)))
        if (match) {
          current.shown = at
          if (pin !== p.changes.at(-1)?.[1]) p.changes.push([at, pin])
        } else if (p.last.tick > 0 && !document.querySelector('#hud')?.inert) p.skew++
      }
    }
    requestAnimationFrame(paint)
  }
  requestAnimationFrame(paint)
  p.data = () => ({
    tx: p.tx,
    rx: p.rx,
    frames: p.frames,
    rendered: p.rendered,
    countdown: p.countdown,
    inputs: p.inputs,
    changes: p.changes,
    skew: p.skew,
    wrongSeat: p.wrongSeat,
    events: p.events,
    lifecycle: p.lifecycle,
    version: p.version,
    edges: p.edges,
    receipts: p.receipts,
    crossings: p.crossings,
    origin: performance.timeOrigin,
  })
}

const round = (n) => Math.round(n * 100) / 100
export function stats(sample) {
  const s = sample.toSorted((a, b) => a - b)
  const q = (p) => round(s[Math.min(s.length - 1, Math.floor(p * s.length))])
  return s.length ? { n: s.length, p50: q(0.5), p95: q(0.95), p99: q(0.99), max: q(1) } : null
}

const traffic = (rows) => {
  const totals = {}
  for (const [, type, bytes] of rows) {
    const t = (totals[type] ??= { count: 0, bytes: 0, max: 0 })
    t.count++
    t.bytes += bytes
    t.max = Math.max(t.max, bytes)
  }
  return totals
}

export function compare(host, guest) {
  const emitted = new Map(),
    received = new Map()
  const errors = []
  for (const f of host.frames) {
    const key = f.round + '/' + f.tick + '/' + f.sum
    if (f.sent && !f.dropped) (emitted.get(key) || emitted.set(key, []).get(key)).push(f)
  }
  for (const f of guest.frames) {
    const pair = emitted.get(f.round + '/' + f.tick + '/' + f.sum)
    const source = pair?.filter((h) => h.at <= f.at + 2).at(-1)
    if (!source || source.bytes !== f.bytes) {
      errors.push([f.round, f.tick])
      continue
    }
    received.set(f.at, source)
  }
  return { received, errors }
}

export function summarize(host, guest, { start, end, clear = end }) {
  const during = (t) => t >= start && t < end
  const { received } = compare(host, guest)
  const frames = host.frames.filter((f) => during(f.at))
  const delivered = guest.frames.filter((f) => during(f.at) && received.has(f.at))
  const intervals = guest.rendered.filter(([t, at]) => during(t) && received.has(at))
  const rx = guest.rx.filter(([t]) => during(t))
  const data = traffic(rx)
  const changes = guest.inputs.filter(([t, key]) => during(t) && key === 'key')
  const timing = []
  let lastChange = 0
  for (const [key] of changes) {
    // A congested reliable link can show several changes close together
    // after recovery. Never attribute the same HUD transition to two keys.
    const event = guest.changes.find(([time]) => time >= key && time > lastChange && time < clear + 2000)
    if (event) lastChange = event[0]
    const posted = host.inputs.find(([time, kind]) => kind === 'pin' && time >= key && time < key + 2000)
    timing.push({ key, worker: posted?.[0], next: event?.[0] })
  }
  const age = intervals.map(([t, at]) => t - received.get(at).at)
  const split = Math.floor(age.length / 2)
  return {
    generated: frames.length,
    skipped: frames.filter((f) => !f.sent).length,
    injectedDrops: frames.filter((f) => f.dropped).length,
    received: delivered.length,
    p2pBytes: data,
    fromGuest: traffic(guest.tx.filter(([t]) => during(t))),
    guestPayloadMbit: round(((data.frame?.bytes || 0) * 8) / (end - start) / 1000),
    queueB: stats(frames.map((f) => f.queue)),
    afterSendB: stats(frames.filter((f) => f.afterSend !== undefined).map((f) => f.afterSend)),
    rttMs: stats(rx.filter(([, type]) => type === 'pong').map(([t, , , sent]) => t - guest.origin - sent)),
    // Age of the last received guest snapshot sampled each rAF. Source
    // time is worker publication on the host page, excludes worker cost.
    receiptAgeMs: stats(delivered.map((f) => f.at - received.get(f.at).at)),
    displayedAgeMs: stats(age),
    ageByHalf: [stats(age.slice(0, split)), stats(age.slice(split))],
    keyToHostPostMs: stats(timing.filter((e) => e.worker).map((e) => e.worker - e.key)),
    keyToHudFrameMs: stats(timing.filter((e) => e.next).map((e) => e.next - e.key)),
    keysOver2s: timing.filter((e) => e.next - e.key > 2000).length,
    keyAttempts: timing.length,
  }
}
