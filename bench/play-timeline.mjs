// First observed changes in the live browser. These are sampled snapshots,
// unlike exact simulation ticks in pace.ts. Use them for case review.
export function observeGame() {
  const events = []
  const previous = new Map()
  const seen = new Set()
  function observe(f) {
    const { heroes, basin, tick } = f
    if (!basin) return
    function note(who, name, value = true, extra) {
      events.push({ tick, who, name, value, extra })
    }
    function change(who, name, value, extra) {
      const k = who + '/' + name
      if (previous.get(k) === value) return
      previous.set(k, value)
      note(who, name, value, extra)
    }
    function first(who, name, value, extra) {
      const k = who + '/' + name
      if (seen.has(k)) return
      seen.add(k)
      note(who, name, value, extra)
    }
    change('both', 'world', basin.stage)
    change('both', 'event', basin.event?.name ?? null)
    change('both', 'active', !!basin.event?.active)
    if (basin.event?.name === 'blood') {
      const mobs = basin.creatures.filter((c) => c.hp && (c.kind === 'caller' || c.kind === 'zombie'))
      const callers = mobs.filter((c) => c.kind === 'caller')
      change('both', 'callers', callers.length, {
        stage: basin.event.stage,
        alive: f.count,
        at: callers.map((c) => [c.x, c.y]),
        horde: mobs.length,
        marks: basin.bites.length,
        deaths: basin.teams.map((t) => t.muster?.losses),
      })
    }
    basin.sites.forEach((p, i) => {
      change('site' + i, 'owner', p.owner, p.name)
      if (p.rescue) first('site' + i, 'family', p.rescue.at, p.rescue)
      change('site' + i, 'evacuation', p.evacuation?.start, p.owner)
      if (p.evacuation) change('site' + i, 'quiet', p.evacuation.clear, p.owner)
    })
    for (const i of [0, 1]) {
      const h = heroes[i],
        t = basin.teams[i]
      const body = h.slot < 0 ? (h.back ? 'waiting' : 'commander') : h.kind
      change(i, 'body', h.life, [h.slot, body, h.hp])
      change(i, 'era', t.era)
      if (t.muster) {
        const m = t.muster
        change(i, 'capacity', t.cap, f.count[i])
        if (m.at) change(i, 'assembled', m.at, [m.entered, m.sent, m.origin, m.blocked, f.count[i]])
        if (t.supply.at)
          change(i, 'paid', t.supply.at, [
            m.paid,
            t.supply.sent,
            t.supply.origin,
            t.supply.forward,
            f.reserves[i],
          ])
        if (m.entered === 250) first(i, 'all first entries', f.count[i])
        if (!f.count[i]) first(i, 'eliminated')
      }
      change(i, 'rank', t.mastery, { renown: t.renown, at: t.promotions?.[t.mastery - 1] })
      change(i, 'Q', t.bashStyle ?? 'standard')
      for (const key of ['riposte', 'rallyStrike']) {
        if (t[key] && t[key] > tick) first(i, key + '/' + t[key], t[key], h.act)
      }
      for (const r of f.releases ?? []) {
        if (r.side === i && r.technique)
          first(i, 'J/' + r.seq, r.technique, {
            release: r.tick,
            push: !!r.riposte,
            extra: !!r.secondary,
            outcome: r.outcome,
            amount: r.amount,
          })
      }
      change(i, 'phase', t.phase, [t.primary, t.path, t.secondary])
      change(i, 'active producers', t.supply.active)
      change(i, 'trained major', t.native)
      change(i, 'deployed', t.majorState.deployed)
      change(i, 'rescues', t.rescues)
      change(i, 'homecoming', t.household, t.marketAt)
      if (t.supply.detour) change(i, 'detour', t.supply.detour.at, t.supply.detour)
      change(i, 'parries', t.parries)
      change(i, 'losses', t.signals.losses)
      change(i, 'supply', t.supply.produced)
      if (h.moving) first(i, 'move')
      if (h.hurt || h.act === 'stagger') first(i, 'hurt', h.hp, body)
      if (h.act !== 'idle' && h.act !== 'dead') first(i, 'action/' + h.act, body)
      if (f.camps[1 - i] < 3000) first(i, 'enemy camp damage')
      if (t.firstBow) first(i, 'first bow', t.firstBow)
      if (t.completion) change(i, 'completion', t.completion.at, [t.completion.kind, t.completion.repair])
      if (t.commitAt) change(i, 'commit', t.commitAt)
      const site = basin.sites.findIndex((p) => p.owner === i)
      if (site !== -1) first(i, 'first flag', site)
      const job = basin.buildings.find((p) => p.owner === i && p.progress < 1 && p.hp > 0 && !p.vacant)
      if (job) first(i, 'work started', job.kind, job.site)
      if (t.captures) first(i, 'capture', t.captures)
      if (t.squadNews) change(i, 'squad', t.squadNews.at, t.squadNews.event)
      if (t.ferry) first(i, 'crossing')
      if (t.note && ['ferryGo', 'sailingNow', 'ferryStopped', 'ferryLanded'].includes(t.note))
        change(i, 'ferry', t.noteAt, [t.note, basin.sites[3].contested, basin.sites[3].owner, t.sailing])
      for (const r of t.raids ?? [])
        change(i, 'outage/' + r.serial + '/' + r.at, r.ended ?? 'start', [
          r.kind, r.source, r.squad, r.ended, r.displaced, r.paid, r.first, r.missed,
        ])
      if (t.majorState.impact) change(i, 'major impact', t.majorState.impact)
    }
  }
  return { events, observe }
}

// A keyboard fighter alternates short and held J and deliberately guards
// during combat. The game's own keyboard aim chooses the legal target.
export function fightKeys(f, i) {
  const h = f.heroes[i],
    v = f.basin
  const distance = (p) => Math.hypot(p.x - h.x, p.y - h.y)
  const engaged =
    distance(f.heroes[1 - i]) < 340 ||
    h.hurt ||
    v.creatures.some((m) => m.hp && distance(m) < 250) ||
    v.buildings.some((b) => b.owner === 1 - i && b.hp && distance(b) < 180) ||
    (i ? h.x < 700 : h.x > 2620)
  if (!engaged) return []
  const beat = f.tick % 188
  if (beat < 12 || (beat >= 46 && beat < 58) || (beat >= 84 && beat < 136)) return ['j']
  return beat >= 150 && beat < 175 ? ['k'] : []
}
