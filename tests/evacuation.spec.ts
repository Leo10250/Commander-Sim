import { test, expect } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { ECONOMY } from '../src/game/content'
import { economicPoint, makeSites } from '../src/game/map'
import { CAMPS, guardRadius, SIDES, type Vec } from '../src/game/model'
import { fight, fixture, observe, pair, shot, stage, state } from './players'

// The villages on this map sit east of the blue camp and west of the red
// camp, each on its own bank with an open road for the returning army.
const seed = 104
function trainingPlots(home: boolean) {
  const sites = makeSites(seed)
  return SIDES.map((s) => economicPoint(home ? CAMPS[s] : sites[s], ECONOMY.indexOf('training'), home, s))
}

// Set up a recent raid and two waves of old casualties. From the first
// tick onward all movement, spending, production and repairs are ordinary.
function raided(game: Battle, home: Vec[]) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const p = b.sites[s]
    p.owner = s
    b.teams[s].rally = s
    // The village barracks takes the hit. The home training camp supplies
    // recruits and its eight extra roster slots were filled before the raid.
    b.land.add(s, -1, 'training', home[s], true)
    for (const u of b.units(s).slice(game.size)) b.enlist(u, u)
    const post = b.land.add(s, s, 'barracks', { x: p.x + (s ? 94 : -94), y: p.y + 112 }, true)
    b.land.hit(post, 8, s ? 0 : 1)
    for (const u of b.units(s).slice(0, 8)) {
      u.hp = 0
      game.fallen(u)
      u.rest = u.vacantUntil = 0
    }
    game.army.wave[s] = 6
    game.army.command(game.heroes[s], 'hold', game.tick)
  }
}

test('R · raids divert only the forward share, the next wave returns after rejoin', async ({ browser }) => {
  const { h, g } = await pair(browser, 40, true)
  try {
    await observe(h)
    const home = trainingPlots(true)
    await fixture(h, `(${raided.toString()})(battle, ${JSON.stringify(home)})`, seed)
    await fight(h, g)
    await expect.poll(async () => (await state(h)).basin!.teams.map((t) => t.supply.sent)).toEqual([6, 6])
    const f = await state(h)
    for (const s of [0, 1] as const) {
      const t = f.basin!.teams[s],
        q = t.supply
      expect(q.active).toBe(1)
      expect(q.forward).toBe(0)
      expect(q.detour).toMatchObject({ site: s, at: q.at, count: 3, recovery: true })
      // The three arrivals straddle the camp door. They only need to walk
      // to the edge of the village's Hold ring at 74 units per second.
      const flag = f.basin!.sites[s]
      const walk = Math.hypot(home[s].x - flag.x, home[s].y + 41 - flag.y) - guardRadius(f.size)
      expect(q.detour!.seconds).toBe(Math.round(walk / 74))
      expect(f.reserves[s]).toBe(20 - 6 + q.produced)
      expect(t.cap).toBe(48)
      expect(f.count[s]).toBe(t.cap - 2)
    }
    const card = async (p: typeof h, side: number) => {
      await p.keyboard.press('z')
      const z = p.locator('#supply-info')
      await expect(z).toContainText(side ? '3 人从主营出发' : '3 via home')
      await expect(z).toContainText(side ? '居民返回' : 'Return in')
      await shot(p, side ? 'recovery-zh' : 'recovery-en')
    }
    await Promise.all([card(h, 0), card(g, 1)])
    await g.reload()
    await stage(g, 'game')
    await g.keyboard.press('z')
    await expect(g.locator('#supply-info')).toContainText('3 人从主营出发')
    await expect
      .poll(async () => (await state(h)).basin!.teams.map((t) => t.waveSite), { timeout: 21000 })
      .toEqual([0, 1])
    await expect.poll(async () => (await state(h)).basin!.teams.map((t) => t.supply.forward)).toEqual([2, 2])
    const fresh = await state(h)
    for (const s of [0, 1] as const) {
      const q = fresh.basin!.teams[s].supply
      expect(q.active).toBe(1)
      expect(q.destination).toBe(s)
      expect(q.detour).toEqual(f.basin!.teams[s].supply.detour)
      expect(fresh.reserves[s]).toBe(20 - 8 + q.produced)
      expect(q.sent).toBe(2)
      expect(fresh.count[s]).toBe(48)
      expect(fresh.basin!.sites[s].evacuation).toBeUndefined()
    }
    await shot(g, 'recovered-zh')
  } finally {
    await Promise.all([h.close(), g.close()])
  }
})

// An actual hostile party is already at the last flag. Let the occupants
// take it. The former owners get no gift, remote order or free repair.
function contested(game: Battle, s: 0 | 1, plot: Vec) {
  const b = game.basin!,
    e = s ? 0 : 1
  b.creatures = []
  const p = b.sites[s]
  p.owner = s
  b.teams[s].rally = s
  b.land.add(s, s, 'training', plot, true)
  for (const side of [0, 1] as const) game.army.command(game.heroes[side], 'hold', game.tick)
  b.command(game.heroes[e], { dispatch: { x: p.x, y: p.y, op: 'create', slot: 1, share: 25 } } as never, 0)
  for (const u of b.units(e))
    if (u.group === 1) {
      u.x = p.x + ((u.slot % 4) - 2) * 14
      u.y = p.y + ((u.slot % 3) - 1) * 15
    }
  game.heroes[s].y = p.y
  // Preserve the first published arrival while the client sends key-up.
  // A delayed observation must not turn the walk into a run past the flag.
  const advance = game.advance.bind(game)
  game.advance = (...args) => {
    const offset = (game.heroes[s].x - p.x) * (s ? -1 : 1)
    if (game.tick % 2 === 0 && game.inputs[s].dx && offset > -28) return
    advance(...args)
  }
}

for (const s of [0, 1] as const)
  test('R · lose all land, walk back with no squads and restore the worksite · ' + s, async ({ browser }) => {
    const { h, g } = await pair(browser, 40, true)
    const e = s ? 0 : 1,
      defender = [h, g][s],
      invader = [h, g][e]
    try {
      await observe(h)
      await fixture(h, `(${contested.toString()})(battle, ${s}, ${JSON.stringify(trainingPlots(false)[s])})`, seed)
      await fight(h, g)
      await expect.poll(async () => (await state(h)).basin!.sites[s].owner).toBe(e)
      const fallen = await state(h),
        lost = fallen.basin!
      expect(lost.sites.filter((p) => p.owner === s)).toHaveLength(0)
      expect(lost.teams[s].rally).toBe(-1)
      expect(lost.teams[s].supply.active).toBe(0)
      const post = lost.buildings.find((p) => p.site === s && p.kind === 'training')!
      expect(post.owner).toBe(e)
      expect(post.hp).toBe(0)
      await shot(defender, 'lost-' + s)
      await expect(invader.locator('[data-squad="1"]')).toBeVisible()
      await invader.keyboard.down('1')
      try {
        await expect.poll(async () => (await state(h)).basin!.teams[e].squads.every((q) => !q)).toBe(true)
      } finally {
        await invader.keyboard.up('1')
      }
      await defender.keyboard.press('1')
      const key = s ? 'a' : 'd'
      const target = lost.sites[s].x
      await defender.keyboard.down(key)
      try {
        await expect
          .poll(async () => ((await state(h)).heroes[s].x - target) * (s ? -1 : 1), {
            timeout: 12500,
            intervals: [40, 70],
          })
          .toBeGreaterThan(-28)
      } finally {
        await defender.keyboard.up(key)
      }
      await expect.poll(async () => (await state(h)).basin!.sites[s].owner, { timeout: 27500 }).toBe(s)
      const regained = (await state(h)).basin!
      expect(regained.teams[s].squads.every((q) => !q)).toBe(true)
      expect(regained.teams[s].rally).toBe(s)
      const ruin = regained.buildings.find((p) => p.site === s && p.kind === 'training')!
      expect(ruin.owner).toBe(s)
      expect(ruin.serial).toBeGreaterThan(post.serial!)
      expect(ruin.hp).toBe(0)
      expect(regained.teams[s].supply.active).toBe(0)
      await shot(defender, 'retaken-' + s)
      await expect
        .poll(async () => (await state(h)).basin!.teams[s].supply.active, { timeout: 43000 })
        .toBe(1)
      const restored = await state(h)
      const repair = restored.basin!.buildings.find((p) => p.site === s && p.kind === 'training')!
      expect(repair.scar).toBe(true)
      expect(repair.serial).toBe(ruin.serial)
      expect(repair.owner).toBe(s)
      expect(repair.hp).toBe(repair.max)
      expect(repair.progress).toBe(1)
      expect(restored.heroes[s].order).toBe('follow')
      expect(restored.basin!.teams[s].squads.every((q) => !q)).toBe(true)
      console.log('lost / recaptured / active', s, fallen.tick, regained.sites[s].raisedAt, restored.tick)
      await shot(defender, 'producing-' + s)
    } finally {
      await Promise.all([h.close(), g.close()])
    }
  })
