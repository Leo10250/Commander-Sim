import { test, expect, type Page } from '@playwright/test'
import { SAFE_SECONDS, structureHealth, wallOffsets } from '../src/game/map'
import type { Battle } from '../src/game/battle'
import { pair, observe, fixture, fight, shot, state, stage, hostRunner } from './players'

const button = (p: Page, action: string) => p.locator('[data-office="' + action + '"]')
const count = (p: Page) => p.locator('#office .work-count')
function damagedStart(battle: Battle) {
  const b = battle.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const team = b.teams[s]
    battle.army.command(battle.heroes[s], 'hold', battle.tick)
    for (const action of ['repairOff', 'upgradeOff'] as const)
      b.land.request(s, { site: -1, action, slot: -1, raised: 0, serial: 0 })
    b.sites[s].owner = s
    b.sites[4 + s].owner = s
    Object.assign(team, { era: 1, points: 110 })
    // Let the host choose legal plots on this map, then start with the work complete.
    const built = (site: number, action: 'tower' | 'barracks' | 'training') => {
      b.land.request(s, { site, action, slot: -1, raised: 0, serial: 0 })
      const post = b.buildings.find((p) => p.owner === s && p.site === site && p.kind === action)!
      b.land.releaseSoldier(b.units(s)[post.worker])
      post.progress = 1
      post.hp = post.max
      return post
    }
    const tower = built(s, 'tower')
    const barracks = built(-1, 'barracks')
    const training = built(4 + s, 'training')
    b.land.hit(tower, 170, s ? 0 : 1)
    b.land.hit(barracks, 9999, s ? 0 : 1)
    b.land.hit(training, 180, s ? 0 : 1)
  }
}

declare global {
  interface Window {
    heldWorks: { ids: number[]; release: () => void }
    endRaid: () => number
  }
}

// An opening hit alone can expire while a slow browser is still navigating
// the office. Neutral traps keep these plots unsafe without causing damage.
// Let the real worker run the full quiet interval after the final alarm.
function raid(battle: Battle) {
  const b = battle.basin!
  const posts = b.buildings.filter((p) => p.hp < p.max || p.kind === 'bastion')
  for (const p of posts) b.fight.warn('trap', -1, p, p, 1, 60, 0)
  const traps = b.zones.filter((z) => z.kind === 'trap' && z.owner === -1)
  self.endRaid = () => {
    for (const z of traps) z.left = 0
    for (const p of posts) b.land.safety.attacked(p.owner, p.site)
    return battle.tick
  }
}

async function endRaid(h: Page) {
  const worker = await hostRunner(h)
  return worker.evaluate(() => self.endRaid())
}

// Hold the first guest order and its network retry before delivery. Resume
// unmodified inputs to the actual host worker in their arrival order.
async function holdOrder(p: Page, action: 'sweep' | 'upgradeOn') {
  await p.evaluate((heldAction) => {
    const post = Worker.prototype.postMessage
    const pending: (() => void)[] = []
    let hold = true
    window.heldWorks = {
      ids: [],
      release: () => {
        hold = false
        for (const send of pending) send()
        pending.length = 0
      },
    }
    Worker.prototype.postMessage = function (
      msg: unknown,
      options?: StructuredSerializeOptions | Transferable[],
    ) {
      const request = msg as { type: string; side: number; id: number; cmd?: { works?: { action: string } } }
      const send = () => post.call(this, msg, options as StructuredSerializeOptions)
      if (request.type === 'input' && request.side === 1 && request.cmd?.works?.action === heldAction) {
        window.heldWorks.ids.push(request.id)
        if (hold) {
          pending.push(send)
          return
        }
      }
      send()
    }
  }, action)
}

async function releaseRetry(h: Page) {
  await h.waitForFunction(() => window.heldWorks.ids.length >= 2, undefined, { timeout: 3500 })
  await h.evaluate(() => window.heldWorks.release())
  expect(new Set(await h.evaluate(() => window.heldWorks.ids)).size).toBe(1)
}

test('a repair pass is acknowledged once, survives rejoin and cancels only the waiting jobs', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await holdOrder(h, 'sweep')
  // Each camp, its village and its outpost are on the same bank in this world.
  await fixture(h, `(${damagedStart.toString()})(battle); (${raid.toString()})(battle)`, 351)
  await fight(h, g)
  const both = (fn: (p: Page) => Promise<unknown>) => Promise.all([fn(h), fn(g)])
  const all = (key: string) => both((p) => button(p, key).click())
  await both(async (p) => {
    await p.keyboard.press('b')
    await expect(button(p, 'site/-1')).toHaveAttribute('aria-pressed', 'true')
    await button(p, 'all').click()
    await expect(button(p, 'all')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(p, 'repairOn')).toHaveAttribute('aria-pressed', 'false')
    await expect(button(p, 'upgradeOn')).toHaveAttribute('aria-pressed', 'false')
    await expect(button(p, 'sweep')).toContainText('3')
    await expect(count(p)).toContainText(/0 (waiting|等候)/)
  })

  await h.keyboard.press('Tab')
  for (let i = 0; i < 7 && !(await button(h, 'sweep').evaluate((el) => el === document.activeElement)); i++)
    await h.keyboard.press('ArrowRight')
  await expect(button(h, 'sweep')).toBeFocused()
  await h.keyboard.press('Enter')
  await button(g, 'sweep').click()
  await expect(button(g, 'sweep')).toBeDisabled()
  await g.keyboard.press('Enter')
  await releaseRetry(h)
  await both((p) => expect(count(p)).toContainText(/3 (waiting|等候)/))
  await all('queue')
  await all('pauseWork')
  await both((p) => expect(button(p, 'resumeWork')).toBeEnabled())
  await both((p) => expect(count(p)).toContainText(/3 (paused|暂停)/))
  await endRaid(h)
  await all('all')
  await all('locate')
  await both((p) => expect(p.locator('.work-feedback')).toContainText('Esc'))
  await shot(g, 'ce-works-locate-zh')
  await both(async (p) => {
    await p.keyboard.press('Escape')
    await expect(p.locator('#office')).toBeHidden()
  })
  await g.reload()
  await stage(g, 'game')
  await expect(g.locator('.timer')).toHaveText(/^19:/)
  await both(async (p) => {
    await p.keyboard.press('b')
    await expect(count(p)).toContainText(/3 (paused|暂停)/)
    await button(p, 'all').click()
    await p
      .locator('.work-rows button')
      .filter({ hasText: /Watchtower|瞭望塔/ })
      .click()
    await button(p, 'prioritize').click()
  })
  const working = async () => (await state(h)).basin!.buildings.filter((p) => p.upgrade)
  await expect
    .poll(async () => (await working()).map((p) => p.kind), { timeout: 20000 })
    .toEqual(['tower', 'tower'])
  const towers = await working()
  for (const p of towers) {
    expect(p.worker).toBeGreaterThanOrEqual(0)
    expect(p.hp).toBe(p.max - 170)
  }
  await both((p) => expect(count(p)).toContainText(/1 (active|施工).*2 (waiting|等候)/))
  await shot(h, 'ce-works-pass-en')
  await all('queue')
  await all('cancelWork')
  await both((p) => expect(count(p)).toContainText(/0 (waiting|等候)/))
  await expect.poll(async () => (await working()).length, { timeout: 38000 }).toBe(0)
  const result = (await state(h)).basin!
  for (const side of [0, 1]) {
    const posts = result.buildings.filter((p) => p.owner === side)
    expect(posts.some((p) => p.kind === 'tower' && p.hp === p.max)).toBe(true)
    expect(posts.some((p) => p.kind === 'barracks' && p.hp === 0 && p.worker < 0)).toBe(true)
    expect(posts.some((p) => p.kind === 'training' && p.hp === p.max - 180 && p.worker < 0)).toBe(true)
  }
  await both((p) => p.close())
})

function afterAttack(battle: Battle) {
  const b = battle.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    Object.assign(b.teams[s], { era: 2, points: 170 })
    battle.army.command(battle.heroes[s], 'hold', battle.tick)
    b.land.safety.attacked(s, -1)
  }
}

test('safe upgrades require confirmation to re-enable, honor pause and cancellation, and finish only the current tier after switch-off', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100, true)
  const both = (fn: (p: Page) => Promise<unknown>) => Promise.all([fn(h), fn(g)])
  const all = (key: string) => both((p) => button(p, key).click())
  const switchIs = (key: string, on: boolean) =>
    both((p) => expect(button(p, key)).toHaveAttribute('aria-pressed', String(on)))
  try {
    await observe(h)
    await holdOrder(h, 'upgradeOn')
    await fixture(h, `(${afterAttack.toString()})(battle); (${raid.toString()})(battle)`)
    await fight(h, g)
    await both(async (p) => {
      await p.setViewportSize({ width: 1152, height: 720 })
      await p.keyboard.press('b')
    })
    await switchIs('repairOff', true)
    await switchIs('upgradeOff', true)
    await both((p) => expect(count(p)).toContainText(/1 (waiting|等候)/))
    await all('upgradeOff')
    await switchIs('upgradeOn', false)
    await both((p) => expect(count(p)).toContainText(/0 (waiting|等候)/))
    await all('queue')
    await all('pauseWork')
    await both((p) => expect(button(p, 'resumeWork')).toBeEnabled())
    await all('upgradeOn')
    await both((p) => expect(p.locator('.work-insight')).toContainText(/wings|城墙/))
    await shot(g, 'ce-upgrade-consent-zh')
    await both((p) => p.keyboard.press('Escape'))
    await switchIs('upgradeOn', false)
    await all('upgradeOn')
    await all('submit')
    await expect(button(g, 'upgradeOn')).toBeDisabled()
    await expect(count(g)).toContainText(/0 暂停/)
    await releaseRetry(h)
    await switchIs('upgradeOff', true)
    await both((p) => expect(count(p)).toContainText(/1 (paused|暂停)/))
    await all('queue')
    await all('cancelWork')
    await both((p) => expect(count(p)).toContainText(/0 (paused|暂停)/))
    await all('all')
    await both((p) => expect(p.locator('.work-insight')).toContainText(/Skipped|跳过/))
    await all('prioritize')
    await both((p) => expect(count(p)).toContainText(/1 (waiting|等候)/))
    const delayed = await state(h)
    const waiting = delayed.basin!.buildings.filter((p) => p.kind === 'bastion')
    expect(waiting).toHaveLength(2)
    expect(waiting.every((p) => p.clear && p.worker < 0 && !p.upgrade)).toBe(true)
    const lastAttack = await endRaid(h)
    await expect
      .poll(
        async () =>
          (await state(h)).basin!.buildings.filter((p) => p.upgrade === 'fort' && p.worker >= 0).length,
        { timeout: 18000 },
      )
      .toBe(2)
    const start = await state(h)
    expect(start.tick - lastAttack).toBeGreaterThanOrEqual(SAFE_SECONDS * 60)
    expect(start.basin!.buildings.some((p) => p.kind === 'wall')).toBe(false)
    expect(
      start
        .basin!.buildings.filter((p) => p.upgrade === 'fort')
        .every((p) => p.hp === structureHealth('bastion')),
    ).toBe(true)
    await all('upgradeOff')
    await switchIs('upgradeOn', false)
    await both((p) => expect(p.locator('.work-insight')).toContainText(/Auto off|自动已关/))
    await shot(h, 'ce-upgrade-finishing-en')
    await g.reload()
    await stage(g, 'game')
    await expect(g.locator('.timer')).toHaveText(/^19:/)
    await both(async (p) => {
      if (!(await p.locator('#office').isVisible())) await p.keyboard.press('b')
    })
    await switchIs('upgradeOn', false)
    await expect
      .poll(async () => (await state(h)).basin!.buildings.filter((p) => p.kind === 'fort').length, {
        timeout: 22000,
      })
      .toBe(2)
    const done = (await state(h)).tick
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(done + 75)
    const end = (await state(h)).basin!
    for (const side of [0, 1]) {
      const posts = end.buildings.filter((p) => p.owner === side)
      const fort = posts.find((p) => p.kind === 'fort')!
      expect(fort.upgrade).toBeFalsy()
      expect(fort.hp).toBe(structureHealth('fort'))
      expect(posts.filter((p) => p.kind === 'wall').map((p) => p.y - fort.y)).toEqual(wallOffsets)
    }
    await shot(g, 'ce-upgrade-fort-zh')
  } finally {
    await both((p) => p.close())
  }
})
