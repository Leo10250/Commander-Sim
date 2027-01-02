import { expect, test, type Page } from '@playwright/test'
import { configureWorld, PIERS } from '../src/game/atlas'
import type { Battle } from '../src/game/battle'
import { FIELD, homeBank, type Side, type Vec } from '../src/game/model'
import { fight, fixture, observe, pair, shot, signalFixture, stage, state } from './players'

const map = (p: Page) => p.locator('#overview')
const openMap = (p: Page) => p.locator('#open-map')
const act = (p: Page, name: string) => p.locator('[data-atlas="' + name + '"]')
async function target(p: Page, point: Vec) {
  const canvas = map(p).locator('canvas')
  await expect(canvas).toBeVisible()
  const b = (await canvas.boundingBox())!
  await canvas.click({
    position: { x: (point.x / FIELD.width) * b.width, y: (point.y / FIELD.height) * b.height },
  })
}

async function fit(p: Page, layout: 'desktop' | 'compact' = 'desktop') {
  const chart = map(p)
  // The compact map scrolls from the canvas to the order, with a sticky header.
  const height = await chart.evaluate((el) => el.scrollHeight)
  if (layout === 'compact') {
    await expect(chart.locator('.chart-peek')).toBeHidden()
    await expect(p.locator('#field')).toBeHidden()
    await act(p, 'close').hover()
    await p.mouse.wheel(0, -height)
    await expect.poll(() => chart.evaluate((el) => el.scrollTop)).toBe(0)
  }
  await expect(chart.locator('canvas')).toBeInViewport({ ratio: 1 })
  if (layout === 'compact') {
    await p.mouse.wheel(0, height)
    await expect.poll(() => chart.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
    await expect(act(p, 'close')).toBeInViewport({ ratio: 1 })
  }
  await expect(act(p, 'send')).toBeInViewport({ ratio: 1 })
  const errors = await chart.evaluate((el, layout) => {
    const issues: string[] = []
    if (el.scrollWidth > el.clientWidth + 1) issues.push('Map overflows horizontally')
    for (const node of el.querySelectorAll<HTMLElement>(
      'button, .chart-head, .chart-order, .chart-field, .chart-board, .chart-key, .chart-side, .chart-nav, .chart-squads, .chart-commit, .chart-route, .chart-manpower',
    )) {
      if (!node.clientWidth) continue
      if (node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1)
        issues.push(
          (node.dataset.atlas ?? node.className) +
            ' ' +
            node.scrollWidth +
            '×' +
            node.scrollHeight +
            ' > ' +
            node.clientWidth +
            '×' +
            node.clientHeight,
        )
    }
    if (layout === 'compact') return issues
    const a = el.querySelector('.chart-peek')!.getBoundingClientRect(),
      b = document.querySelector('#field')!.getBoundingClientRect()
    if (
      Math.abs(a.x + a.width / 2 - b.x - b.width / 2) > 2 ||
      Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 2
    )
      issues.push('Inset camera missed the fighter')
    return issues
  }, layout)
  expect(errors).toEqual([])
}

const scene = `
  b.creatures=[]
  for(const s of [0,1]){
    b.sites[s].owner=s
    const hero=battle.heroes[s]
    hero.x=s?2420:900;hero.y=980
    battle.army.command(hero,'hold',battle.tick)
    for(const [i,u] of b.units(s).entries()){
      u.x=hero.x+(i%10-5)*15
      u.y=hero.y+(Math.floor(i/10)-5)*15
    }
  }
`

// Let both seats receive the first second of play. Stop on even ticks so
// the worker keeps publishing snapshots while a slow client reviews the map.
const reviewClock = `
  const advance = battle.advance.bind(battle)
  let through = 60
  self.addEventListener('overview-through', e => { through = e.detail ?? Infinity })
  battle.advance = (...args) => {
    if (battle.tick < through) advance(...args)
  }
`
const playThrough = (h: Page, tick?: number) => signalFixture(h, 'overview-through', tick)

test('M accepts live combat, disarms held commands, redirects and recalls with one navigator', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    // The captain keeps the neutral outpost in view for the redirect.
    await fixture(h, scene + `h.x=b.sites[4].x-360;h.y=b.sites[4].y`, 351)
    await fight(h, g)
    const groups = async () => (await state(h)).basin!.teams[0].squads
    const at = (await state(h)).basin!.sites
    await h.keyboard.down('t')
    await expect(h.locator('#tactical')).toBeVisible()
    await h.keyboard.press('m')
    await h.keyboard.up('t')
    await expect(h.locator('#tactical')).toBeHidden()
    await expect(map(h)).toBeVisible()
    await h.keyboard.press('ArrowRight')
    await h.keyboard.press('ArrowLeft')
    await h.keyboard.press('ArrowUp')
    await expect(map(h).locator('.chart-share')).toContainText('30%')
    await h.keyboard.press('ArrowDown')
    await target(h, at[0])
    await expect(map(h).locator('.chart-mission')).toContainText('Defend')
    // A quarter of the 100 soldiers stay home. The order takes 15% of the other 75.
    await expect(map(h).locator('.chart-manpower')).toHaveText('11 leaving · 64 at main force · 11 ground')
    const x = (await state(h)).heroes[0].x
    await h.keyboard.down('d')
    await h.keyboard.press('Space')
    await h.keyboard.press('j')
    await expect.poll(async () => (await state(h)).heroes[0].x).toBeGreaterThan(x + 74)
    await h.keyboard.up('d')
    expect((await groups()).some(Boolean)).toBe(false)
    await shot(h, 'm-defend-en')
    await fit(h)
    await h.keyboard.press('Enter')
    await expect(map(h)).toBeHidden()
    await expect.poll(async () => (await groups())[0]).toMatchObject({ site: 0, start: 11 })
    await h.keyboard.down('f')
    await h.keyboard.press('m')
    await h.keyboard.up('f')
    await h.keyboard.press('1')
    await expect(act(h, 'send')).toBeDisabled()
    await target(h, at[4])
    await expect(act(h, 'send')).toContainText('Redirect')
    await h.keyboard.press('Enter')
    await expect(map(h)).toBeHidden()
    await expect.poll(async () => (await groups())[0]?.site).toBe(4)
    await openMap(h).click()
    await h.keyboard.press('1')
    await act(h, 'add').click()
    await expect(act(h, 'send')).toContainText('Add 10 troops')
    await act(h, 'send').click()
    await expect(map(h)).toBeHidden()
    await expect.poll(async () => (await groups())[0]?.start).toBe(21)
    await h.keyboard.press('m')
    await h.keyboard.press('1')
    await act(h, 'recall').click()
    await expect(act(h, 'send')).toContainText('Recall')
    await act(h, 'send').click()
    await expect(map(h)).toBeHidden()
    await expect.poll(async () => (await groups())[0]?.mission).toBe('return')
    await openMap(g).click()
    await g.keyboard.press('g')
    await g.keyboard.press('ArrowRight')
    await g.keyboard.press('Escape')
    await expect(map(g)).toBeHidden()
    await expect(openMap(g)).toBeFocused()
    await g.keyboard.press('m')
    await g.evaluate(() => window.dispatchEvent(new Event('blur')))
    await expect(map(g)).toBeHidden()
    expect((await state(h)).basin!.teams[1].squads.some(Boolean)).toBe(false)
  } finally {
    await Promise.all([g.close(), h.close()])
  }
})

test('keyboard missions respect a pinned rear, three slots, a held recall and pointer-down review', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    await fixture(
      h,
      scene +
        `
      for(const u of b.units(0).filter(u=>u.hp&&!u.guard).slice(0,17))b.train(u,'archer')
    `,
      351,
    )
    await fight(h, g)
    const mine = async () => (await state(h)).basin!.teams[0]
    await expect(h.locator('[data-order=hold]')).toBeVisible()
    await h.keyboard.press('4')
    await expect.poll(async () => (await mine()).pinned).toBeGreaterThanOrEqual(17)
    const pinned = (await mine()).pinned
    const ids: number[] = []
    for (const [i, pct] of [10, 30, 50].entries()) {
      await h.keyboard.press('m')
      await expect(map(h)).toBeVisible()
      if (i === 0) {
        // A later navigation key must not send under the original pressed button.
        const box = (await act(h, 'send').boundingBox())!
        await h.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await h.mouse.down()
        await h.keyboard.press('ArrowRight')
        await h.mouse.up()
        await h.keyboard.press('g')
        await h.keyboard.press('ArrowRight')
        await h.keyboard.press('ArrowDown')
        await h.keyboard.press('g')
        await expect(map(h).locator('.chart-mission')).toContainText('March')
      } else await h.keyboard.press(i === 1 ? 'ArrowLeft' : 'ArrowRight')
      for (let j = 0; j < Math.abs(i ? i : 1); j++) await h.keyboard.press(i ? 'ArrowUp' : 'ArrowDown')
      await expect(map(h).locator('.chart-share')).toContainText(pct + '%')
      const count = Number((await act(h, 'send').innerText()).match(/(\d+) troops/)?.[1])
      expect(count).toBeGreaterThan(0)
      expect((await mine()).squads.filter(Boolean)).toHaveLength(i)
      await h.keyboard.press('Enter')
      await expect(map(h)).toBeHidden()
      await expect.poll(async () => (await mine()).squads[i]?.start).toBe(count)
      ids.push((await mine()).squads[i]!.ordered)
    }
    // The host recomputes this number from living, unassigned support.
    expect((await mine()).pinned).toBe(pinned)
    await h.keyboard.down('1')
    await h.keyboard.press('m')
    await expect(map(h).locator('.chart-squads')).toBeVisible()
    await expect(act(h, 'send')).toBeDisabled()
    await expect(map(h).locator('.chart-status')).toContainText('All three')
    const now = (await state(h)).tick
    await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(now + 40)
    await h.keyboard.up('1')
    const preserved = (await mine()).squads
    expect(preserved.map((q) => q?.ordered)).toEqual(ids)
    expect(preserved.some((q) => q?.mission === 'return')).toBe(false)
    await h.keyboard.press('3')
    await expect(act(h, 'send')).toBeDisabled()
    await h.keyboard.press('Tab')
    await expect(act(h, 'scout')).toBeFocused()
    await h.keyboard.press('Tab')
    await expect(act(h, 'previous')).toBeFocused()
    await h.keyboard.press('Enter')
    await expect(act(h, 'send')).toContainText('Redirect')
    await fit(h)
    await shot(h, 'm-three-en')
    await h.keyboard.press('Escape')
    expect((await mine()).squads.map((q) => q?.ordered)).toEqual(ids)
  } finally {
    await Promise.all([g.close(), h.close()])
  }
})

for (const survive of [true, false])
  test(
    'M drops an armed send for imminent danger and ' +
      (survive ? 'reopens for review at the same place' : 'clears the old plan on takeover'),
    async ({ browser }) => {
      const { h, g } = await pair(browser, 100)
      try {
        await observe(h)
        await fixture(
          h,
          scene +
            reviewClock +
            `
      b.sites[3].owner=0
      // 43 damage at the center. The two rows differ only in initial health.
      h.hp=${survive ? 54 : 40}
      b.fight.warn('shell',1,{x:h.x+200,y:h.y},h,48,4,18)
    `,
          351,
        )
        await fight(h, g)
        await h.keyboard.press('m')
        await target(h, (await state(h)).basin!.sites[3])
        await expect(map(h).locator('#destination')).toContainText('Reed Ferry')
        const send = (await act(h, 'send').boundingBox())!
        await h.mouse.move(send.x + send.width / 2, send.y + send.height / 2)
        await h.mouse.down()
        // The map must close on the warning, before the shell lands at tick 240.
        await playThrough(h, 224)
        await expect(map(h)).toBeHidden()
        expect((await state(h)).heroes[0].hp).toBe(survive ? 54 : 40)
        await h.mouse.up()
        await playThrough(h)
        await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(270)
        expect((await state(h)).heroes[0].slot < 0).toBe(survive)
        await h.keyboard.press('m')
        if (survive) {
          await expect(map(h).locator('#destination')).toContainText('Reed Ferry')
          await expect(act(h, 'send')).toContainText('Review changes')
          await h.keyboard.press('Enter')
        } else {
          await expect(map(h).locator('#destination')).not.toContainText('Reed Ferry')
        }
        await expect(act(h, 'send')).toContainText('Send')
        expect((await state(h)).basin!.teams[0].squads.some(Boolean)).toBe(false)
        await h.keyboard.press('Escape')
      } finally {
        await Promise.all([g.close(), h.close()])
      }
    },
  )

function ferryScene(game: Battle, side: Side, pier: Vec, migration: boolean) {
  const b = game.basin!
  b.creatures = []
  b.sites[3].owner = side
  if (migration) b.wild.schedule('migration', 9, 1)
  for (const s of [0, 1] as const) {
    const hero = game.heroes[s]
    b.sites[s].owner = s
    if (!migration && s !== side) {
      game.army.command(hero, 'hold', game.tick)
      continue
    }
    // A migration lasts until defeated. Hold both approaches with archers
    // while the captains review the warning out of combat.
    const front = b.event?.points[s]
    const at = front ? { x: front.x + (s ? -62 : 62), y: front.y - 80 } : pier
    Object.assign(hero, at)
    game.army.command(hero, 'hold', game.tick)
    for (const [i, u] of b.units(s).filter((u) => u.hp && !u.guard).entries()) {
      if (migration) b.train(u, 'archer')
      u.x = at.x + (i % 9 - 4) * 16
      u.y = at.y + (Math.floor(i / 9) - 4) * 16
    }
    const flag = b.sites[s === side ? 3 : s]
    hero.x = flag.x
    hero.y = flag.y
  }
  // Only a live sighting authorizes a ferry raid. Eight of the 75 mobile
  // troops watch the far yard in slot 3, leaving 67 for the 15% detachment.
  const yard = b.buildings.find((p) => p.owner !== side && p.kind === 'yard')!
  const watch = { x: yard.x + (side ? 180 : -180), y: yard.y + 180 }
  b.command(game.heroes[side], { ...game.inputs[side], dispatch: { ...watch, share: 10, slot: 3 } }, 0)
  for (const [i, u] of b.units(side).filter((u) => u.group === 3).entries()) {
    u.x = watch.x + i * 12
    u.y = watch.y
  }
}

async function ferry(h: Page, g: Page, side: Side, review?: 'migration' | 'boarding') {
  // Opposite home banks with quiet piers away from roaming guards.
  const seed = 118
  configureWorld(seed)
  const pier = PIERS[homeBank(side)]
  await observe(h)
  const setup = `(${ferryScene.toString()})(battle, ${side}, ${JSON.stringify(pier)}, ${review === 'migration'})`
  await fixture(h, review ? setup + reviewClock : setup, seed)
  await fight(h, g)
  return pier
}

test('compact warning, route conflict, end of event and guest history survive reconnect', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await ferry(h, g, 0, 'migration')
    await h.setViewportSize({ width: 768, height: 480 })
    await h.keyboard.press('m')
    await act(h, 'pier').click()
    await expect(map(h).locator('.chart-way')).toContainText('may arrive first')
    await act(h, 'ferry').click()
    await act(h, 'more').click()
    await fit(h, 'compact')
    await shot(h, 'm-warning-en')
    await act(h, 'hazard').click()
    await expect(map(h).locator('.chart-warning')).toContainText('South')
    await expect(map(h).locator('.chart-warning')).toContainText('Slay the dragons · Dodge their dives')
    await h.keyboard.press('Escape')
    await g.keyboard.press('m')
    await expect(act(g, 'hazard')).toContainText('巨龙迁徙')
    await act(g, 'hazard').click()
    await expect(map(g).locator('.chart-warning')).toContainText('东')
    await playThrough(h, 9 * 60)
    await expect.poll(async () => (await state(h)).basin!.event?.active).toBe(true)
    await playThrough(h)
    await expect(map(g).locator('.chart-recent')).toContainText('巨龙迁徙结束')
    await expect(act(g, 'hazard')).toBeHidden()
    await g.reload()
    await stage(g, 'game')
    await expect(g.locator('.timer')).toHaveText(/^\d+:\d{2}$/)
    await g.keyboard.press('z')
    await expect(g.locator('#supply-info')).toContainText('巨龙迁徙结束')
    await shot(g, 'm-history-zh')
  } finally {
    await Promise.all([g.close(), h.close()])
  }
})

test('M compares the same raid and restores a real crossing on a Chinese guest reload', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await ferry(h, g, 1, 'boarding')
    const team = async () => (await state(h)).basin!.teams[1]
    const squad = g.locator('#groups [data-squad="1"]')
    await openMap(g).click()
    await act(g, 'pier').click()
    await expect(act(g, 'ferry')).toBeVisible()
    await expect(act(g, 'walk')).toHaveAttribute('aria-pressed', 'true')
    await expect(map(g).locator('.chart-effect')).toContainText('15→10')
    const party = '出发 10 人 · 主力剩 57 人 · 地面兵 10'
    await expect(map(g).locator('.chart-manpower')).toHaveText(party)
    await act(g, 'ferry').click()
    await expect(act(g, 'ferry')).toHaveAttribute('aria-pressed', 'true')
    await expect(map(g).locator('.chart-manpower')).toHaveText(party)
    await expect(map(g).locator('.chart-way')).toContainText('水路')
    await expect(map(g).locator('.chart-stages')).toContainText('登船 4')
    await shot(g, 'm-ferry-zh')
    await fit(g)
    await act(g, 'more').click()
    await g.setViewportSize({ width: 768, height: 480 })
    await expect(map(g).locator('.chart-squads')).toBeVisible()
    await shot(g, 'm-small-zh')
    await fit(g, 'compact')
    await act(g, 'send').click()
    // Two seconds of real play admit the order but cannot finish four seconds of boarding.
    await playThrough(h, 3 * 60)
    await expect.poll(async () => (await team()).sailing).toBe(1)
    await expect(map(g)).toBeHidden()
    await expect.poll(async () => (await team()).ferry).toBeGreaterThan(0)
    const booked = (await team()).squads[0]!
    expect(booked).toMatchObject({ mission: 'guard', start: 10 })
    await expect(squad).toHaveAttribute('aria-label', /集结场/)
    // The host snapshot omits the guest's chosen producer during boarding.
    // After landing the squad order identifies the exact yard.
    expect(booked.landingTarget).toBeUndefined()
    expect(booked.landingSerial).toBeUndefined()
    const v = (await state(h)).basin!
    const expected = v.buildings.findIndex((p) => p.owner === 0 && p.kind === 'yard')
    expect(expected).toBeGreaterThanOrEqual(0)
    await g.reload()
    await stage(g, 'game')
    await expect(map(g)).toBeHidden()
    await expect(squad).toHaveAttribute('aria-label', /渡船运兵.*集结场/)
    await playThrough(h)
    await expect.poll(async () => (await team()).squads[0]?.mission).toBe('raid')
    const landed = (await team()).squads[0]!
    expect(landed.post).toBe(expected)
    expect(landed.postSerial).toBe(v.buildings[expected].serial)
    await expect(squad).toContainText('集结场')
    await g.keyboard.press('m')
    await g.keyboard.press('1')
    await expect(act(g, 'send')).toBeDisabled()
    await expect(map(g).locator('.chart-mission')).toContainText('集结场')
    await shot(g, 'm-landed-zh')
  } finally {
    await Promise.all([g.close(), h.close()])
  }
})

test('the ferry shortcut reuses a pier guard and preserves its approved group while another slot is free', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    const pier = await ferry(h, g, 0)
    const mine = async () => (await state(h)).basin!.teams[0]
    await h.keyboard.press('m')
    await h.keyboard.press('2')
    await target(h, pier)
    await expect(map(h).locator('#destination')).toHaveText('West pier')
    await h.keyboard.press('ArrowRight')
    await expect(map(h).locator('#destination')).toHaveText('East pier')
    await h.keyboard.press('ArrowLeft')
    await expect(map(h).locator('#destination')).toHaveText('West pier')
    await expect(map(h).locator('.chart-effect')).toContainText('guard here')
    await expect(act(h, 'send')).toContainText('Send 10 troops')
    await h.keyboard.press('Enter')
    await expect.poll(async () => (await mine()).squads[1]).toMatchObject({ mission: 'guard', start: 10 })
    await expect(map(h)).toBeHidden()
    await h.keyboard.press('m')
    await act(h, 'pier').click()
    await expect(act(h, 'ferry')).toBeVisible()
    await act(h, 'ferry').click()
    await expect(act(h, 'send')).toContainText('Ferry squad 2')
    await expect(map(h).locator('.chart-note')).toContainText('You stay ashore')
    await expect(map(h).locator('.chart-way')).toContainText('By water')
    await fit(h)
    await shot(h, 'm-pier-reuse-en')
    await act(h, 'send').click()
    await expect.poll(async () => (await mine()).sailing).toBe(2)
    await expect(map(h)).toBeHidden()
    expect((await mine()).squads[1]?.start).toBe(10)
    expect((await mine()).squads[0]).toBeNull()
  } finally {
    await Promise.all([h.close(), g.close()])
  }
})

test('a flag changing hands while M is open cannot redirect a reviewed order', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    await fixture(
      h,
      scene +
        reviewClock +
        `
      const flag=b.sites[4]
      // Watch the flag without contesting its capture.
      g.x=flag.x+380;g.y=flag.y
      h.x=flag.x;h.y=flag.y
      battle.army.command(h,'hold',battle.tick)
      for(const [i,u] of b.units(0).entries()){
        u.x=flag.x+(i%10-5)*12;u.y=flag.y+(Math.floor(i/10)-5)*12
      }
    `,
      351,
    )
    await fight(h, g)
    await g.keyboard.press('m')
    await target(g, (await state(h)).basin!.sites[4])
    await expect(map(g).locator('.chart-mission')).toContainText('占领')
    await expect(act(g, 'send')).toContainText('派出')
    expect((await state(h)).basin!.sites[4].owner).toBe(-1)
    await playThrough(h)
    await expect.poll(async () => (await state(h)).basin!.sites[4].owner).toBe(0)
    await expect(act(g, 'send')).toContainText('查看变更')
    await g.keyboard.press('Enter')
    await expect(act(g, 'send')).toContainText('派出')
    expect((await state(h)).basin!.teams[1].squads.some(Boolean)).toBe(false)
    await g.keyboard.press('Escape')
    await expect(map(g)).toBeHidden()
  } finally {
    await Promise.all([g.close(), h.close()])
  }
})
