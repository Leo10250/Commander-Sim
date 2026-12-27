import { test, expect, type Page } from '@playwright/test'
import type { Battle } from '../src/game/battle'
import { pair, observe, fixture, fight, shot, state, stage } from './players'

const button = (p: Page, action: string) => p.locator('[data-office="' + action + '"]')
const count = (p: Page) => p.locator('#office .work-count')
function damagedStart(battle: Battle) {
  const b = battle.basin!
  b.creatures = []
  for (const s of [0, 1] as const) {
    const team = b.teams[s]
    battle.army.command(battle.heroes[s], 'hold', battle.tick)
    if (team.maintenance.auto)
      b.land.request(s, { site: -1, action: 'repairOff', slot: -1, raised: 0, serial: 0 })
    b.sites[s].owner = s
    b.sites[4 + s].owner = s
    Object.assign(team, { era: 1, points: 110 })
    const tower = b.land.add(s, s, 'tower', b.sites[s], true)
    const barracks = b.land.add(s, -1, 'barracks', { x: s ? 3170 : 150, y: 1250 }, true)
    const range = b.land.add(s, 4 + s, 'range', b.sites[4 + s], true)
    b.land.hit(tower, 170, s ? 0 : 1)
    b.land.hit(barracks, 9999, s ? 0 : 1)
    b.land.hit(range, 180, s ? 0 : 1)
    for (const [index, at] of [tower, barracks, range].entries()) {
      Object.assign(b.units(s)[index], { x: at.x + 8, y: at.y + 12 })
    }
  }
}

declare global {
  interface Window {
    queuedSweep: { ids: number[]; release: () => void }
  }
}

// Hold the first guest sweep and its network retry before delivery. Resume
// unmodified inputs to the actual host worker in their arrival order.
async function holdSweep(p: Page) {
  await p.evaluate(() => {
    const post = Worker.prototype.postMessage
    const pending: (() => void)[] = []
    let hold = true
    window.queuedSweep = {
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
      if (request.type === 'input' && request.side === 1 && request.cmd?.works?.action === 'sweep') {
        window.queuedSweep.ids.push(request.id)
        if (hold) {
          pending.push(send)
          return
        }
      }
      send()
    }
  })
}

test('a repair pass is acknowledged once, survives rejoin and cancels only the waiting jobs', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await holdSweep(h)
  await fixture(h, `(${damagedStart.toString()})(battle)`)
  await fight(h, g)
  const both = (fn: (p: Page) => Promise<unknown>) => Promise.all([fn(h), fn(g)])
  const all = (key: string) => both((p) => button(p, key).click())
  await both(async (p) => {
    await p.keyboard.press('b')
    await expect(button(p, 'all')).toHaveAttribute('aria-pressed', 'true')
    await expect(button(p, 'sweep')).toContainText('3')
  })

  await h.keyboard.press('Tab')
  for (let i = 0; i < 7 && !(await button(h, 'sweep').evaluate((el) => el === document.activeElement)); i++)
    await h.keyboard.press('ArrowRight')
  await expect(button(h, 'sweep')).toBeFocused()
  await h.keyboard.press('Enter')
  await button(g, 'sweep').click()
  await expect(button(g, 'sweep')).toBeDisabled()
  await g.keyboard.press('Enter')
  await h.waitForFunction(() => window.queuedSweep.ids.length >= 2, undefined, { timeout: 3000 })
  await h.evaluate(() => window.queuedSweep.release())
  await both((p) => expect(count(p)).toContainText('3'))
  expect(new Set(await h.evaluate(() => window.queuedSweep.ids)).size).toBe(1)
  await all('queue')
  await all('pauseWork')
  await both((p) => expect(button(p, 'resumeWork')).toBeEnabled())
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
    expect(posts.some((p) => p.kind === 'range' && p.hp === p.max - 180 && p.worker < 0)).toBe(true)
  }
  await both((p) => p.close())
})
