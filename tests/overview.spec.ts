import { expect, test, type Page } from '@playwright/test'
import { landingTarget } from '../src/game/ferry'
import { FIELD, type Vec } from '../src/game/model'
import { fight, fixture, observe, pair, shot, stage, state } from './players'

const map = (p: Page) => p.locator('#overview')
const act = (p: Page, name: string) => p.locator('[data-atlas="' + name + '"]')
async function target(p: Page, point: Vec) {
  const canvas = map(p).locator('canvas')
  const b = (await canvas.boundingBox())!
  await canvas.click({
    position: { x: (point.x / FIELD.width) * b.width, y: (point.y / FIELD.height) * b.height },
  })
}

async function fit(p: Page) {
  await expect(act(p, 'send')).toBeInViewport({ ratio: 1 })
  await expect(map(p).locator('canvas')).toBeInViewport({ ratio: 1 })
  const errors = await map(p).evaluate((el) => {
    const issues: string[] = []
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
    const a = el.querySelector('.chart-peek')!.getBoundingClientRect(),
      b = document.querySelector('#field')!.getBoundingClientRect()
    if (
      Math.abs(a.x + a.width / 2 - b.x - b.width / 2) > 2 ||
      Math.abs(a.y + a.height / 2 - b.y - b.height / 2) > 2
    )
      issues.push('Inset camera missed the fighter')
    return issues
  })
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

test('M accepts live combat, disarms held commands, redirects and recalls with one navigator', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    await fixture(h, scene)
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
    await expect(map(h).locator('.chart-manpower')).toContainText('85')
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
    await expect.poll(async () => (await groups())[0]?.site).toBe(0)
    await h.keyboard.down('f')
    await h.keyboard.press('m')
    await h.keyboard.up('f')
    await h.keyboard.press('1')
    await expect(act(h, 'send')).toBeDisabled()
    await target(h, at[4])
    await expect(act(h, 'send')).toContainText('Redirect')
    await h.keyboard.press('Enter')
    await expect.poll(async () => (await groups())[0]?.site).toBe(4)
    await act(h, 'open').click()
    await h.keyboard.press('1')
    await act(h, 'add').click()
    await expect(act(h, 'send')).toContainText('Add ')
    await act(h, 'send').click()
    await expect.poll(async () => (await groups())[0]?.start ?? 0).toBeGreaterThan(15)
    await h.keyboard.press('m')
    await h.keyboard.press('1')
    await act(h, 'recall').click()
    await expect(act(h, 'send')).toContainText('Recall')
    await act(h, 'send').click()
    await expect.poll(async () => (await groups())[0]?.mission ?? 'return').toBe('return')
    await act(g, 'open').click()
    await g.keyboard.press('g')
    await g.keyboard.press('ArrowRight')
    await g.keyboard.press('Escape')
    await expect(map(g)).toBeHidden()
    await expect(act(g, 'open')).toBeFocused()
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
            `
      // 43 damage at the center. The two rows differ only in initial health.
      h.hp=${survive ? 54 : 40}
      b.fight.warn('shell',1,{x:h.x+200,y:h.y},h,48,4,18)
    `,
        )
        await fight(h, g)
        await h.keyboard.press('m')
        await target(h, (await state(h)).basin!.sites[3])
        await expect(map(h).locator('#destination')).toContainText('Reed Ferry')
        const send = (await act(h, 'send').boundingBox())!
        await h.mouse.move(send.x + send.width / 2, send.y + send.height / 2)
        await h.mouse.down()
        await expect(map(h)).toBeHidden()
        await h.mouse.up()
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

test('compact warning, route conflict, end of event and guest history survive reconnect', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  try {
    await observe(h)
    await fixture(
      h,
      scene +
        `
      b.wild.schedule('migration',9,1)
      b.sites[3].owner=0
      for(const [i,u] of b.units(0).entries()){
        u.x=1240+(i%10-5)*14;u.y=1550+(Math.floor(i/10)-5)*14
      }
      h.x=1240;h.y=1550;battle.army.command(h,'hold',battle.tick)
      // Exercise real warning and resolution. Shorten only the active time.
      b.event.duration=3
    `,
    )
    await fight(h, g)
    await h.setViewportSize({ width: 768, height: 480 })
    await h.keyboard.press('m')
    await act(h, 'pier').click()
    await expect(map(h).locator('.chart-way')).toContainText('may arrive first')
    await act(h, 'ferry').click()
    await act(h, 'more').click()
    await fit(h)
    await shot(h, 'm-warning-en')
    await act(h, 'hazard').click()
    await expect(map(h).locator('.chart-warning')).toContainText('South')
    await expect(map(h).locator('.chart-warning')).toContainText('dive circles')
    await h.keyboard.press('Escape')
    await g.keyboard.press('m')
    await expect(act(g, 'hazard')).toContainText('巨龙迁徙')
    await act(g, 'hazard').click()
    await expect(map(g).locator('.chart-warning')).toContainText('东')
    await expect(map(g).locator('.chart-recent')).toContainText('巨龙迁徙结束')
    await g.reload()
    await stage(g, 'game')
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
    await observe(h)
    await fixture(
      h,
      scene +
        `
      b.sites[3].owner=1
      g.x=2080;g.y=1550
      battle.army.command(g,'hold',battle.tick)
      for(const [i,u] of b.units(1).entries()){
        u.x=2080+(i%10-5)*14;u.y=1550+(Math.floor(i/10)-5)*14
      }
    `,
    )
    await fight(h, g)
    const team = async () => (await state(h)).basin!.teams[1]
    await act(g, 'open').click()
    await act(g, 'pier').click()
    await expect(act(g, 'ferry')).toBeVisible()
    await expect(act(g, 'walk')).toHaveAttribute('aria-pressed', 'true')
    await expect(map(g).locator('.chart-effect')).toContainText('15→10')
    const party = await map(g).locator('.chart-manpower').innerText()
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
    await fit(g)
    await act(g, 'send').click()
    await expect.poll(async () => (await team()).sailing).toBe(1)
    await expect(map(g)).toBeHidden()
    await expect.poll(async () => (await team()).ferry).toBeGreaterThan(0)
    const booked = (await team()).squads[0]!
    expect(booked.start).toBe(15)
    // Observe on the opposite seat. Only the issuing side sees the chosen
    // producer during boarding, then the raid is public after landing.
    expect(booked.landingTarget).toBeUndefined()
    expect(booked.landingSerial).toBeUndefined()
    const v = (await state(h)).basin!
    const expected = landingTarget(v, 1, 1)
    expect(expected).toBeGreaterThanOrEqual(0)
    await g.reload()
    await stage(g, 'game')
    await expect(map(g)).toBeHidden()
    await expect.poll(async () => (await team()).squads[0]?.mission).toBe('raid')
    const landed = (await team()).squads[0]!
    expect(landed.post).toBe(expected)
    expect(landed.postSerial).toBe(v.buildings[expected].serial)
    await g.keyboard.press('m')
    await g.keyboard.press('1')
    await expect(act(g, 'send')).toBeDisabled()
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
    await observe(h)
    await fixture(
      h,
      scene +
        `
      b.sites[3].owner=0
      h.x=1180;h.y=1470
      battle.army.command(h,'hold',battle.tick)
      for(const [i,u] of b.units(0).entries()){
        u.x=1240+(i%10-5)*14;u.y=1550+(Math.floor(i/10)-5)*14
      }
    `,
    )
    await fight(h, g)
    const mine = async () => (await state(h)).basin!.teams[0]
    await h.keyboard.press('m')
    await h.keyboard.press('2')
    await target(h, { x: 1240, y: 1550 })
    await expect(map(h).locator('#destination')).toHaveText('West pier')
    await h.keyboard.press('ArrowRight')
    await expect(map(h).locator('#destination')).toHaveText('East pier')
    await h.keyboard.press('ArrowLeft')
    await expect(map(h).locator('#destination')).toHaveText('West pier')
    await expect(map(h).locator('.chart-effect')).toContainText('guard here')
    await expect(act(h, 'send')).toContainText('Send 15')
    await h.keyboard.press('Enter')
    await expect.poll(async () => (await mine()).squads[1]?.mission).toBe('guard')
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
    expect((await mine()).squads[1]?.start).toBe(15)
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
        `
      const flag=b.sites[4]
      h.x=flag.x;h.y=flag.y
      battle.army.command(h,'hold',battle.tick)
      for(const [i,u] of b.units(0).entries()){
        u.x=flag.x+(i%10-5)*12;u.y=flag.y+(Math.floor(i/10)-5)*12
      }
    `,
    )
    await fight(h, g)
    await g.keyboard.press('m')
    await target(g, (await state(h)).basin!.sites[4])
    await expect(act(g, 'send')).toContainText('派出')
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
