import { test, expect, type Page } from '@playwright/test'
import { fixture, fight, observe, state, pair, shot, signalFixture } from './players'
import type { Battle } from '../src/game/battle'

const button = (p: Page, key: string) => p.locator('#office [data-office="' + key + '"]').first()

// Each camp, its village and its outpost share a bank on this map.
// Both crews still have to travel to their remote jobs.
const seed = 983

// Stop on an even, published tick while the two clients inspect the queue.
// Still let each real command run through the next snapshot so its receipt
// and assigned crew are visible even when the renderer is several seconds late.
function checkpoints(game: Battle, until: number) {
  const advance = game.advance.bind(game)
  self.addEventListener('maintenance-through', (event) => {
    until = (event as CustomEvent<number>).detail ?? Infinity
  })
  game.advance = (...args) => {
    if (game.tick < until || game.tick % 2 || game.seats.some((seat) => seat.queue.length)) advance(...args)
  }
}

const through = (host: Page, tick?: number) => signalFixture(host, 'maintenance-through', tick)

// Existing infrastructure at home, village and outpost on both banks.
function damaged(game: Battle, automatic: boolean) {
  const b = game.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const t = b.teams[s]
    // Keep automatic tier changes separate from repairing the original posts.
    b.land.request(s, { site: -1, raised: 0, slot: -1, serial: 0, action: 'upgradeOff' })
    if (t.maintenance.auto && (!automatic || !s))
      b.land.request(s, { site: -1, raised: 0, slot: -1, serial: 0, action: 'repairOff' })
    const e = s ? 0 : 1
    const h = game.heroes[s]
    const yard = b.buildings.find((p) => p.kind === 'yard' && p.owner === s)!
    const posts = [yard]
    for (const i of [s, s + 4]) {
      const site = b.sites[i]
      site.owner = s
      posts.push(
        b.land.add(
          s,
          i,
          i < 4 ? 'tower' : 'training',
          { x: site.x + (s ? -1 : 1) * (i < 4 ? 94 : -94), y: site.y + (i < 4 ? 112 : 206) },
          true,
        ),
      )
    }
    for (const p of posts) b.land.hit(p, p.kind === 'tower' ? 190 : 10000, e)
    h.x = yard.x + (s ? -56 : 56)
    h.y = yard.y
    game.army.command(h, 'hold', game.tick)
  }
}

for (const auto of [false, true]) {
  test(
    'H · three damaged sites per side, local F, a single remote pass and ' +
      (auto ? 'hands-off repair' : 'manual service'),
    async ({ browser }) => {
      test.setTimeout(115000)
      const { h, g } = await pair(browser, 100, true)
      try {
        await observe(h)
        await fixture(h, `
          (${damaged.toString()})(battle, ${auto});
          (${checkpoints.toString()})(battle, 422)
        `, seed)
        await fight(h, g)
        const manual = auto ? g : h,
          sweep = auto ? h : g
        const first = await state(h)
        const team = first.basin!.teams[0]
        expect(team.maintenance.auto).toBe(false)
        expect(first.basin!.teams.map((t) => t.supply.active)).toEqual([0, 0])
        const bounds = first.heroes.map((p) => ({ x: p.x, y: p.y }))
        await sweep.keyboard.press('b')
        await expect(button(sweep, 'site/-1')).toHaveAttribute('aria-pressed', 'true')
        await button(sweep, 'all').click()
        await expect(button(sweep, 'all')).toHaveAttribute('aria-pressed', 'true')
        await expect(button(sweep, 'repairOn')).toHaveAttribute('aria-pressed', 'false')
        await expect(button(sweep, 'sweep')).toContainText('3')
        await shot(sweep, auto ? 'pass-start-en' : 'pass-start-zh')
        await button(sweep, 'sweep').click()
        await expect(sweep.locator('.work-count')).toContainText(/3 (waiting|等候)/)
        await shot(sweep, auto ? 'pass-one-en' : 'pass-one-zh')
        await sweep.keyboard.press('Escape')
        await expect(sweep.locator('#office')).toBeHidden()
        await expect(manual.locator('#office')).toBeHidden()
        await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(420)
        const interrupted = await state(h)
        expect(interrupted.basin!.buildings.filter((p) => p.worker >= 0)).toHaveLength(0)
        expect(interrupted.basin!.buildings.filter((p) => p.hp === 0)).toHaveLength(4)
        await through(h, 742)
        await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(740)
        if (!auto) {
          const focus = (await state(h)).basin!.teams[0].focus
          expect(focus?.action).toBe('mend')
          expect(focus?.blocked).toBeUndefined()
          await shot(h, 'yard-local-en')
          await h.keyboard.press('f')
          await expect.poll(async () => (await state(h)).basin!.buildings[0].worker).toBeGreaterThanOrEqual(0)
          await h.keyboard.press('b')
          await button(h, 'all').click()
          for (const slot of [4, 5]) {
            await button(h, 'pick/p' + slot).click()
            await expect(button(h, 'submit')).toBeEnabled()
            await button(h, 'submit').click()
            await expect
              .poll(async () => (await state(h)).basin!.buildings[slot].worker)
              .toBeGreaterThanOrEqual(0)
          }
          await shot(h, 'pass-manual-en')
          await h.keyboard.press('Escape')
        }
        const active = await state(h)
        expect(active.basin!.buildings.filter((p) => p.owner === 1 && p.worker >= 0)).toHaveLength(1)
        if (!auto)
          expect(active.basin!.buildings.filter((p) => p.owner === 0 && p.worker >= 0)).toHaveLength(3)
        expect(active.basin!.buildings[2].hp).toBe(0)
        await shot(g, auto ? 'automatic-zh' : 'safe-zh')
        await through(h)
        await expect
          .poll(
            async () => {
              const current = await state(h)
              for (const s of [0, 1]) {
                const t = current.basin!.buildings.filter((p) => p.owner === s)
                if (auto || s === 1) expect(t.filter((p) => p.worker >= 0).length).toBeLessThanOrEqual(1)
                expect(
                  Math.hypot(current.heroes[s].x - bounds[s].x, current.heroes[s].y - bounds[s].y),
                ).toBeLessThan(10)
              }
              return current.basin!.buildings.filter((p) => p.hp < p.max || p.worker >= 0).length
            },
            { timeout: 76000, intervals: [400] },
          )
          .toBe(0)
        const end = await state(h)
        expect(end.basin!.buildings.filter((p) => p.scar)).toHaveLength(6)
        expect(end.basin!.teams.map((t) => t.supply.active)).toEqual([1, 1])
        expect(end.basin!.buildings.map((p) => [p.kind, p.serial])).toEqual(
          first.basin!.buildings.map((p) => [p.kind, p.serial]),
        )
        console.log(
          'H complete',
          auto,
          end.tick,
          end.basin!.teams.map((t) => t.completion),
        )
        await Promise.all(
          [h, g].map(async (p, s) => {
            await p.keyboard.press('b')
            await expect(button(p, 'sweep')).toBeDisabled()
            const automatic = s === 1 && auto
            await expect(button(p, automatic ? 'repairOff' : 'repairOn')).toHaveAttribute(
              'aria-pressed',
              String(automatic),
            )
            await shot(p, 'pass-' + (auto ? 'auto' : 'manual') + '-done-' + (s ? 'zh' : 'en'))
          }),
        )
      } finally {
        await Promise.all([h.close(), g.close()])
      }
    },
  )
}

// A raiding party and a hostile commander are already in position.
// The defender's first menu action happens only after automatic relief.
function raid(game: Battle, red: boolean) {
  const b = game.basin!
  b.creatures = []
  const s = red ? 1 : 0,
    e = red ? 0 : 1,
    d = red ? -1 : 1,
    h = game.heroes[s],
    intruder = game.heroes[e]
  const fort = b.buildings.find((p) => p.owner === s && p.kind === 'bastion')!
  Object.assign(h, { x: fort.x - 106 * d, y: fort.y + 48 })
  game.army.command(h, 'hold', 0)
  game.army.command(intruder, 'hold', 0)
  for (const [i, u] of b.units(e).slice(0, 5).entries()) {
    Object.assign(u, { x: h.x + d * (29 + i * 7), y: h.y + (i - 2) * 14 })
  }
  const site = b.sites[s]
  site.owner = s
  const tower = b.land.add(s, s, 'tower', { x: site.x + 94 * d, y: site.y + 112 }, true)
  b.land.hit(tower, 240, e)
  b.land.hit(fort, 170, e)
  Object.assign(intruder, { x: tower.x + 151 * d, y: tower.y })

  // Keep the first frame within reach until the actual direction key is
  // released. Otherwise the intruder can cross the tower between two polls.
  const advance = game.advance.bind(game)
  game.advance = (...args) => {
    if (game.tick % 2 === 0 && game.inputs[e].dx && Math.hypot(intruder.x - tower.x, intruder.y - tower.y) < 124) return
    advance(...args)
  }
}

for (const s of [0, 1] as const)
  test(
    'H · repel raiders hands-free, then confirm a remote tower replacement under fire · ' + s,
    async ({ browser }) => {
      const { h, g } = await pair(browser, 40)
      const e = s ? 0 : 1,
        player = s ? g : h,
        enemy = s ? h : g
      try {
        await observe(h)
        await fixture(h, `
          (${raid.toString()})(battle, ${!!s});
          (${checkpoints.toString()})(battle, 60)
        `, seed)
        await fight(h, g)
        const read = async () => {
          const f = await state(h),
            v = f.basin!
          return {
            tick: f.tick,
            me: f.heroes[s],
            rival: f.heroes[e],
            foes: f.count[e],
            fort: v.buildings.find((p) => p.kind === 'bastion' && p.owner === s)!,
            tower: v.buildings.find((p) => p.site === s && !p.vacant)!,
          }
        }
        const initial = await read()
        expect(initial.fort.hp).toBeLessThan(initial.fort.max)
        expect(initial.tower.kind).toBe('tower')
        await player.keyboard.down('j')
        await enemy.keyboard.down('k')
        await through(h)
        await shot(player, 'relief-battle-' + s)
        await expect.poll(async () => (await read()).tick).toBeGreaterThan(90)
        await player.keyboard.up('j')
        await player.keyboard.press('q')
        await expect.poll(async () => (await read()).foes, { timeout: 10000 }).toBeLessThan(40)
        // A tower round pushes the intruder 14 units. Keep pressing the
        // attack via real movement, or the structure becomes safe again.
        const closeDistance = async () => {
          const { rival, tower } = await read()
          return Math.hypot(rival.x - tower.x, rival.y - tower.y)
        }
        const advance = async () => {
          if ((await closeDistance()) < 148) return
          const direction = s ? 'd' : 'a'
          await enemy.keyboard.down(direction)
          try {
            await expect.poll(closeDistance, { intervals: [35] }).toBeLessThan(124)
          } finally {
            await enemy.keyboard.up(direction)
          }
        }
        await advance()
        await expect.poll(async () => (await read()).tick).toBeGreaterThan(540)
        // Drop guard to recover stamina, then shield the second advance.
        // Staying exposed through both jobs would kill the raiding captain.
        await enemy.keyboard.up('k')
        await advance()
        await expect
          .poll(async () => (await read()).fort.worker, { timeout: 30000 })
          .toBeGreaterThanOrEqual(0)
        await enemy.keyboard.down('k')
        await expect(player.locator('#office')).toBeHidden()
        await shot(player, 'relief-crew-' + s)
        await advance()
        await expect.poll(async () => (await read()).fort.hp, { timeout: 18000 }).toBe(initial.fort.max)
        await advance()
        const held = await read()
        await through(h, held.tick)
        expect(held.tower.worker).toBe(-1)
        expect(held.tower.hp).toBe(initial.tower.hp)
        expect(held.tower.clear).toBeGreaterThan(11)
        expect(held.rival.slot).toBe(-1)
        expect(held.rival.hp).toBeGreaterThan(0)
        expect(held.rival.hp).toBeLessThan(initial.rival.hp)
        expect(await closeDistance()).toBeLessThan(180)
        expect(Math.abs(held.me.x - held.tower.x)).toBeGreaterThan(360)
        await shot(enemy, 'relief-raider-' + e)
        await player.keyboard.press('b')
        await button(player, 'site/' + s).click()
        await button(player, 'pick/tower').click()
        await button(player, 'submit').click()
        await button(player, 'replace').click()
        await button(player, 'pick/training').click()
        await button(player, 'submit').click()
        await expect(button(player, 'submit')).toContainText(s ? '确认' : 'Confirm')
        expect((await read()).tower.serial).toBe(held.tower.serial)
        await shot(player, 'relief-confirm-' + s)
        await button(player, 'submit').click()
        await through(h)
        await expect.poll(async () => (await read()).tower.kind).toBe('training')
        const start = await read()
        await enemy.keyboard.up('k')
        expect(start.tower.serial).not.toBe(held.tower.serial)
        expect(start.tower.worker).toBeGreaterThanOrEqual(0)
        expect(start.tower.progress).toBeLessThan(1)
        await player.keyboard.press('Escape')
        // Wire progress is rounded to three decimals. Wait for the same
        // snapshot to show the finished building and the worker's release.
        await expect.poll(async () => {
          const { tower } = await read()
          return { progress: tower.progress, worker: tower.worker }
        }, { timeout: 24000 }).toEqual({ progress: 1, worker: -1 })
        const end = await read()
        expect(end.tower.hp).toBeGreaterThan(0)
        expect(end.tower.worker).toBe(-1)
        expect(end.tower.hp).toBe(end.tower.max)
        expect(end.tower.serial).toBe(start.tower.serial)
        await expect.poll(async () => (await state(h)).basin!.teams[s].supply.active).toBe(1)
        expect(Math.abs(end.me.x - end.tower.x)).toBeGreaterThan(360)
        await shot(enemy, 'relief-end-' + e)
        console.log(
          'defense',
          s,
          held.foes,
          held.tick,
          held.tower.hp,
          held.rival.hp,
          start.tick,
          end.tick,
          end.me.hp,
        )
      } finally {
        await Promise.all([h.close(), g.close()])
      }
    },
  )
