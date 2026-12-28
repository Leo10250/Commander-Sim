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
