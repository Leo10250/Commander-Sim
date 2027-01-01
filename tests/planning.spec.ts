import { test, expect, type Page } from '@playwright/test'
import { act, fixture, newPlayer, observe, pair, setSize, shot, state } from './players'

async function start(p: Page, timer = /^0:0[1-9]$/) {
  await act(p, 'start').click()
  await expect(p.locator('.timer')).toHaveText(timer)
}

async function frozen(p: Page) {
  await p.waitForTimeout(140)
  const tick = (await state(p)).tick
  await p.waitForTimeout(370)
  expect((await state(p)).tick).toBe(tick)
  return tick
}

async function soloDrill(p: Page) {
  await act(p, 'solo').click()
  // A drill starts with the camp and crew already available.
  await p.selectOption('[data-pick=matchEvent]', 'blood')
  await observe(p)
}

test('solo planning pauses play and reserves each project until the player resumes', async ({ browser }) => {
  const p = await newPlayer(browser)
  await soloDrill(p)
  await fixture(p, `
    blue.era = 1
    blue.points = 106
    b.legacies.offer(0, 'battle')
  `)
  await start(p)
  const key = (k: string) => p.keyboard.press(k)
  const hud = p.locator('#hud')
  await expect(p.locator('#lineage-toggle')).toBeVisible()
  await expect(p.locator('#legend-choice')).toBeHidden()
  await p.keyboard.down('s')
  await p.keyboard.down('j')
  await key('b')
  await expect(hud).toHaveAttribute('data-planning', 'office')
  await expect(p.locator('.office-era')).toContainText('Paused')
  await frozen(p)
  await shot(p, 'planning-build')
  await key('Escape')
  await expect(p.locator('#office')).toBeHidden()
  const resumed = (await state(p)).tick
  await expect.poll(async () => (await state(p)).tick).toBeGreaterThan(resumed + 6)
  await expect.poll(async () => (await state(p)).heroes[0].moving).toBeFalsy()
  await p.keyboard.up('s')
  await p.keyboard.up('j')
  await key('c')
  await expect(p.locator('#lineage')).toBeVisible()
  await frozen(p)
  await key('h')
  await expect(hud).toHaveAttribute('data-planning', 'legends')
  await expect(p.locator('#lineage')).toBeHidden()
  await frozen(p)
  await key('y')
  await expect.poll(async () => !!(await state(p)).basin?.teams[0].legend).toBeTruthy()
  await p.locator('#lineage-toggle').click()
  await p.locator('[data-lineage=arcane]').click()
  await p.locator('#lineage-confirm').click()
  await expect.poll(async () => (await state(p)).basin?.teams[0].primary).toBe('arcane')
  await key('b')
  const planning = await frozen(p)
  await p.locator('[data-office="pick/smith"]').click()
  await key('Enter')
  await expect.poll(async () => (await state(p)).basin?.buildings.some(b => b.owner === 0 && b.kind === 'smith')).toBeTruthy()
  await expect(p.locator('#office')).toBeVisible()
  await p.locator('[data-office="pick/training"]').click()
  await p.locator('[data-office=submit]').click()
  const jobs = async () => (await state(p)).basin!.buildings.filter(b => b.owner === 0 && b.progress < 1)
  await expect.poll(async () => (await jobs()).map(b => b.kind).sort()).toEqual(['smith', 'training'])
  expect(new Set((await jobs()).map(b => b.worker)).size).toBe(2)
  await expect(p.locator('#office')).toBeVisible()
  expect(await frozen(p)).toBe(planning)
  await act(p, 'pause').click()
  await expect(p.locator('#office')).toBeHidden()
  const at = await frozen(p)
  await act(p, 'resume').click()
  await expect.poll(async () => (await state(p)).tick).toBeGreaterThan(at + 8)
  await p.close()
})

test('the build shortcut leads from a full camp to an empty settlement', async ({ browser }) => {
  const p = await newPlayer(browser, true)
  await soloDrill(p)
  await fixture(p, `
    const v = b.sites[0]
    v.owner = 0
    b.creatures = b.creatures.filter(m => Math.hypot(m.x - v.x, m.y - v.y) > 350)
    for (const action of ['smith', 'training', 'tower'])
      b.land.request(0, { action, site: -1, raised: 0, slot: -1, serial: 0 })
    for (let i = 0; i < 1200 && b.buildings.some(p => p.owner === 0 && p.progress < 1); i++) {
      battle.advance(true)
      battle.fx.length = 0
    }
  `, 351)
  await start(p, /^0:1\d$/)
  const launch = p.locator('#build-launch [data-office=open]')
  await expect(launch).toBeVisible()
  await expect(launch).toBeEnabled()
  const buildings = (await state(p)).basin!.buildings.filter(b => b.owner === 0)
  expect(buildings.filter(b => b.site === -1 && b.progress === 1).map(b => b.kind))
    .toEqual(expect.arrayContaining(['smith', 'training', 'tower']))
  expect(buildings.some(b => b.site === 0)).toBeFalsy()
  await p.keyboard.press('b')
  const destination = p.locator('[data-office="place/0"]')
  await expect(destination).toBeVisible()
  await expect(destination).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('.office-era')).toContainText('已暂停')
  const planning = await frozen(p)
  await shot(p, 'planning-remote')
  await p.locator('[data-office="pick/smith"]').click()
  await expect(destination).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('[data-office="place/-1"]')).toHaveCount(0)
  await p.locator('[data-office=submit]').click()
  await expect.poll(async () => (await state(p)).basin?.buildings.find(b =>
    b.owner === 0 && b.site === 0 && b.kind === 'smith')?.worker).toBeGreaterThanOrEqual(0)
  expect((await state(p)).tick).toBe(planning)
  await p.close()
})

test('F previews the nearby plot before committing a crew', async ({ browser }) => {
  const p = await newPlayer(browser)
  await soloDrill(p)
  await fixture(p, `
    h.x -= (h.dir === 0 ? 1 : -1) * 230
    h.y += 426
  `, 351)
  await start(p)
  await expect.poll(async () => (await state(p)).basin?.teams[0].focus?.action).toBe('training')
  await p.keyboard.press('f')
  await expect(p.locator('#hud')).toHaveAttribute('data-planning', 'office')
  await expect(p.locator('.work-insight')).toContainText('Training Camp')
  await frozen(p)
  await p.keyboard.press('Escape')
  await expect(p.locator('#office')).toBeHidden()
  expect((await state(p)).basin?.buildings.some(b => b.kind === 'training' && b.owner === 0)).toBeFalsy()
  await p.close()
})

test('a real rival muster links the live map to paused defense at the threatened settlement', async ({ browser }) => {
  const p = await newPlayer(browser)
  await soloDrill(p)
  await fixture(p, `
    const v = b.sites[0]
    b.creatures = b.creatures.filter(m => Math.hypot(m.x - v.x, m.y - v.y) > 350)
    v.owner = 0
    b.land.add(0, 0, 'training', {x: v.x - 115, y: v.y + 44}, true)
    for (let i=0; i<8400 && !b.practice.empire?.report.raid; i++) {
      battle.advance(true)
      battle.fx.length = 0
    }
  `, 351)
  await act(p, 'start').click()
  const alert = p.locator('#warning')
  await expect(alert).toContainText('Raid forming')
  await expect(alert).toHaveAttribute('data-office', 'protect/0')
  const muster = await state(p)
  expect(muster.basin?.empire?.raid).toMatchObject({ stage: 'muster', target: 0 })
  expect(muster.basin?.empire?.raid?.count).toBeGreaterThan(0)
  await p.keyboard.press('m')
  await expect(p.locator('.chart-warning')).toContainText('gold flag')
  const mapTick = (await state(p)).tick
  await expect.poll(async () => (await state(p)).tick).toBeGreaterThan(mapTick + 6)
  await shot(p, 'empire-map')
  await p.keyboard.press('m')
  await alert.click()
  await expect(p.locator('[data-office="site/0"]')).toHaveAttribute('aria-pressed', 'true')
  await expect(p.locator('.work-insight')).toContainText('At risk · Training Camp')
  await expect(p.locator('.work-insight')).toContainText('gold flag')
  await frozen(p)
  await shot(p, 'empire-defense')
  await p.locator('[data-office=squad]').click()
  await expect.poll(async () => (await state(p)).basin?.teams[0].squads.some(q => q?.site === 0 && q.mission === 'guard')).toBeTruthy()
  await p.close()
})

test('fixed-size solo keeps the live building panel', async ({ browser }) => {
  const p = await newPlayer(browser)
  await act(p, 'solo').click()
  await setSize(p, 40)
  await observe(p)
  await start(p, /^19:/)
  await p.keyboard.press('b')
  const tick = (await state(p)).tick
  await expect.poll(async () => (await state(p)).tick).toBeGreaterThan(tick + 10)
  await expect(p.locator('#office')).toBeVisible()
  await p.close()
})

test('both seats can build without pausing an expanding-army room', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await h.locator('[data-act=size][data-n=growth]').click()
  await expect(g.locator('.fixed-size strong')).toHaveText('扩军模式')
  await act(g, 'ready').click()
  await observe(h)
  await start(h, /^19:/)
  await expect(g.locator('.timer')).toHaveText(/^19:/)
  for (const p of [h, g]) {
    await p.keyboard.press('b')
    await expect(p.locator('#office')).toBeVisible()
    await expect(p.locator('#hud[data-planning]')).toHaveCount(0)
  }
  const tick = (await state(h)).tick
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(tick + 12)
  await Promise.all([h.close(), g.close()])
})
