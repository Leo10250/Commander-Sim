import type { Battle } from '../src/game/battle'
import { SIDES, type Side, type Vec } from '../src/game/model'

// Runs outside the game. Leave the comparison definition in engagements.ts intact.
// Sample actual strikes (including failed guards) separately from confirmed PvP damage.
export function journey(game: Battle) {
  const b = game.basin!
  const at = () => Math.round(game.tick / 6) / 10
  const owners = b.sites.map((v) => v.owner)
  const state = SIDES.map(() => ({
    firstAction: null as number | null,
    firstOrder: null as number | null,
    firstCombat: null as number | null,
    firstPvP: null as number | null,
    firstBuild: null as number | null,
    firstCapture: null as number | null,
    firstRescue: null as number | null,
    firstDeployment: null as number | null,
    promotions: [] as number[],
    crossings: {} as Record<number, number>,
    captures: [] as { site: number; name: string; from: number; at: number }[],
    takeovers: [] as { at: number; slot: number; kind?: string; hp: number; left: number }[],
    actions: {} as Record<string, number>,
    direct: new Set<number>(),
    finalActive: new Set<number>(),
    peakAtClash: 0,
    peakLiving: 0,
    nearEmpty: 0,
    closingLiving: 0,
    closingReserve: 0,
    lastSlot: -1,
    lastBack: false,
  }))
  let peakPair = [0, 0],
    peakAt = 0
  let lastContact = -1
  function contact(s: Side, from: Vec, to: Vec) {
    state[s].firstCombat ??= at()
    const attacker = 'side' in from ? from.side : 'owner' in from ? from.owner : undefined
    if ((attacker !== 0 && attacker !== 1) || s === attacker) return
    const second = Math.floor(game.tick / 60)
    for (const i of SIDES) {
      const q = state[i]
      q.firstPvP ??= at()
      q.finalActive.add(second)
      if (b.teams[i].era === 3 && (from === game.heroes[i] || to === game.heroes[i])) q.direct.add(second)
    }
    if (lastContact === game.tick) return
    lastContact = game.tick
    const counts = SIDES.map((i) => game.army.count(game.heroes[i]))
    for (const i of SIDES) state[i].peakAtClash = Math.max(state[i].peakAtClash, counts[i])
    if (Math.min(...counts) > Math.min(...peakPair)) {
      peakPair = counts
      peakAt = at()
    }
  }
  const hurt = b.fight.hurt.bind(b.fight)
  b.fight.hurt = (victim, power, from, player) => {
    const hp = victim.hp
    const killed = hurt(victim, power, from, player)
    if (hp > victim.hp) contact(victim.side, from, victim)
    return killed
  }
  const hero = game.hitHero.bind(game)
  game.hitHero = (victim, from, ...args) => {
    const hp = victim.hp
    const result=hero(victim, from, ...args)
    if (hp > victim.hp) contact(victim.side, from, victim)
    return result
  }
  const input = game.input.bind(game)
  game.input = (side, cmd) => {
    if (cmd.order || cmd.pin || cmd.dispatch) state[side].firstOrder ??= at()
    if (cmd.order || cmd.pin || cmd.dispatch || cmd.dx || cmd.dy || cmd.press || cmd.interact || cmd.project)
      state[side].firstAction ??= at()
    input(side, cmd)
  }
  const strike = b.interactStrike.bind(b)
  b.interactStrike = (h, move, power) => {
    const q = state[h.side]
    const key = (h.kind ?? h.weapon) + '-' + move
    q.actions[key] = (q.actions[key] ?? 0) + 1
    const renown = b.teams[h.side].renown,
      kills = h.kills
    strike(h, move, power)
    if (renown !== b.teams[h.side].renown || kills !== h.kills) q.firstCombat ??= at()
  }
  return {
    update() {
      for (const s of SIDES) {
        const t = b.teams[s],
          q = state[s],
          h = game.heroes[s]
        if (q.promotions.length < t.mastery) while (q.promotions.length < t.mastery) q.promotions.push(at())
        if (t.renown < 128 || q.crossings[64] === undefined) {
          for (const threshold of [6, 12, 16, 24, 32, 64])
            if (t.renown >= threshold) q.crossings[threshold] ??= at()
        }
        if (q.lastSlot !== h.slot || q.lastBack !== !!h.back) {
          q.takeovers.push({ at: at(), slot: h.slot, kind: h.kind, hp: h.hp, left: +h.back.toFixed(2) })
          q.lastSlot = h.slot
          q.lastBack = !!h.back
        }
        if (t.completion && !t.completion.repair) q.firstBuild ??= at()
        if (t.major >= 0) q.firstDeployment ??= at()
        if (game.tick % 30 === 0) {
          const n = game.army.count(h)
          if (n <= 1) q.nearEmpty += 0.5
          q.peakLiving = Math.max(n, q.peakLiving)
        }
      }
      if (game.tick % 2 === 0)
        b.sites.forEach((v, i) => {
          const s = v.owner
          if (owners[i] === s) return
          if (s !== -1) {
            const q = state[s]
            q.firstCapture ??= at()
            if (v.name === 'wagon' && v.spent && owners[i] === -1) q.firstRescue ??= at()
            q.captures.push({ site: i, name: v.name, from: owners[i], at: at() })
          }
          owners[i] = s
        })
    },
    result(s: Side) {
      const { lastSlot, lastBack, direct, finalActive, ...data } = state[s]
      const t = b.teams[s]
      return {
        ...data,
        peakPair,
        peakAt,
        renown: t.renown,
        parries: t.parries,
        directIVSeconds: direct.size,
        closingLiving: game.army.count(game.heroes[s]),
        closingReserve: game.army.reserves[s],
        built: t.completion,
        final120: [...finalActive].filter((i) => i >= at() - 120).length,
      }
    },
  }
}
