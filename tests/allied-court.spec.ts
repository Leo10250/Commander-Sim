import { expect, test, type Page } from '@playwright/test'
import type { Frame } from '../src/game/model'
import { act, bankTalents, fixture, newPlayer, stage } from './players'

// Read the incoming frame on each computer, including the guest's personal pack.
type Client = typeof window & { courtFrame: Frame }
async function observeCourt(page: Page) {
  await page.evaluate(async () => {
    const url = '/src/view/world.ts'
    const { World }: typeof import('../src/view/world') = await import(url)
    const accept = World.prototype.accept
    World.prototype.accept = function (frame) {
      (window as Client).courtFrame = frame
      return accept.call(this, frame)
    }
  })
}
function court(page: Page) {
  return page.evaluate(() => {
    const frame = (window as Client).courtFrame
    const j = frame.basin!.journey!, family = j.people!.family
    return {
      tick: frame.tick,
      fruit: j.opening!.estate!.pack.fruit,
      neri: family?.bonds[144]?.favor ?? 0,
      omar: family?.bonds[45]?.favor ?? 0,
      dating: family?.dating?.person,
      spouse: family?.spouse?.person.id,
      otherSpouse: j.people!.otherSpouse,
      towns: j.pledged,
    }
  })
}

const action = (p: Page, name: string) => p.locator('[data-person-action="'+name+'"]')
const selected = (p: Page) => p.locator('.resident-page:not(.family-page) [data-plan][aria-pressed=true]')

async function talk(p: Page, label: string) {
  await expect(p.locator('#road-use')).toBeVisible()
  await p.keyboard.press('f')
  const choice = p.locator('[data-option]').filter({hasText:label})
  // Other nearby actions (e.g. gathering) can add a choice before the desk.
  await expect(choice.or(selected(p))).toBeVisible()
  if (await choice.isVisible()) {
    await choice.click()
    await p.keyboard.press('f')
  }
  await checkVisit(p)
}

async function checkVisit(p: Page) {
  await expect(p.locator('[data-desk=residents]')).toHaveAttribute('aria-pressed','true')
  await expect(p.locator('[data-desk=family]')).toBeVisible()
  await expect(p.locator('.town-desk article > nav [data-desk]')).toHaveCount(2)
  await p.keyboard.press('b')
  await p.keyboard.press('s')
  await expect(p.locator('[data-desk=residents]')).toHaveAttribute('aria-pressed','true')
}

async function family(p: Page, name: string) {
  // Spending a gift can grant a level just as the visitor panel closes.
  await expect(p.locator('#armory.quick-skills')).toBeHidden()
  await p.keyboard.press('b')
  await p.locator('[data-desk=family]').click()
  await p.locator('.family-page [data-plan]').filter({hasText:name}).click()
}

test('Allied rulers can visit each other’s guild masters without sharing town orders or gifts', async ({ browser }) => {
  test.skip(!!process.env.PLAY_URL, 'Local setup with a guild master in each kingdom')
  const host = await newPlayer(browser), guest = await newPlayer(browser, true)
  try {
    await Promise.all([host,guest].map(observeCourt))
    await Promise.all([host,guest].map(bankTalents))
    await fixture(host, `
      const towns = b.frontier.towns.slice(0,2)
      b.creatures = b.creatures.filter(m => towns.every(t => Math.hypot(m.x-t.x,m.y-t.y)>400))
      for (const seat of [0, 1]) battle.asCaptain(seat, () => {
        const hero = battle.heroes[0], town = towns[1-seat]
        if (town.wild >= 0) b.wilderness[town.wild].guards = 0
        Object.assign(hero, {x:town.x, y:town.y, invuln:999})
        if (!b.journey.found(-1)) throw Error('Missing pledge '+town.id)
        b.journey.opening.estate.pack = {fruit:4-seat}
        const ally = towns[seat]
        Object.assign(hero, {x:ally.x-(seat ? 360 : 0), y:ally.y})
      })
      b.journey.wealth.stores[1].stock = {timber:3, steel:3}
    `, 351)
    await act(host,'expedition').click()
    await act(host,'kingdoms').click()
    const code = await host.locator('#room-code').innerText()
    await act(guest,'join').click()
    await guest.locator('#code').fill(code)
    await guest.locator('#codeform button').click()
    await expect(guest.locator('.brief')).toContainText('两国结盟')
    await act(guest,'ready').click()
    await act(host,'start').click()
    for (const p of [host, guest]) {
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
    }

    expect(await court(host)).toMatchObject({fruit:4, neri:0, omar:0, towns:[1]})
    expect(await court(guest)).toMatchObject({fruit:3, neri:0, omar:0, towns:[0]})

    // The guest starts outside Ashwick and follows a pinned visit on foot.
    await family(guest,'Neri')
    await expect(action(guest,'track')).toContainText('前往灰木村')
    const profile=guest.locator('.family-page .resident-preview')
    await expect(profile).toContainText('盟友 · 灰木村')
    await expect(profile).toContainText('好感 0/100')
    await expect(profile).toContainText('喜欢月果')
    await expect(profile).not.toContainText('此城属于另一名领主')
    await action(guest,'track').click()
    await expect(guest.locator('.town-desk')).toBeHidden()
    await guest.keyboard.down('d')
    try {
      await expect(guest.locator('#road-use')).toContainText('交谈 · Neri')
    } finally {
      await guest.keyboard.up('d')
    }
    await talk(guest,'交谈 · Neri')
    await expect(selected(guest)).toContainText('Neri')
    await expect(guest.locator('.town-heading')).toContainText('灰木村')
    await expect(guest.locator('.resident-preview')).toContainText('从你的行囊交付给盟友城镇')
    await expect(guest.locator('.resident-preview')).not.toContainText('城内库存')
    await action(guest,'accept').click()
    await action(guest,'submit').click()
    await expect(guest.locator('.resident-preview')).toContainText('好感 40/100')
    await expect(action(guest,'gift')).toContainText('赠 月果')
    await action(guest,'gift').click()
    await expect.poll(() => court(guest)).toMatchObject({fruit:1, neri:75, omar:0, towns:[0]})

    // Reopening Neri from Family should land in the allied town's visitor view.
    await family(guest,'Neri')
    await guest.locator('[data-visit="144"]').click()
    await checkVisit(guest)
    await expect(selected(guest)).toContainText('Neri')
    await action(guest,'date').click()
    await guest.locator('[data-desk=decision]').click()
    await expect.poll(() => court(guest)).toMatchObject({dating:144})
    await talk(guest,'交谈')
    await expect(selected(guest)).toContainText('Neri')
    await action(guest,'propose').click()
    await guest.locator('[data-desk=decision]').click()
    await expect.poll(() => court(guest)).toMatchObject({spouse:144})
    await expect.poll(() => court(host)).toMatchObject({fruit:4, neri:0, omar:0, otherSpouse:144, towns:[1]})

    // The host takes the untracked F route to the guest's square.
    await talk(host,'Talk to ')
    await expect(host.locator('.town-heading')).toContainText('Redwake')
    await host.locator('[data-plan]').filter({hasText:'Omar'}).click()
    await expect(action(host,'visit')).toContainText('Talk +20')
    await action(host,'visit').click()
    await expect.poll(() => court(host)).toMatchObject({fruit:4, neri:0, omar:20, towns:[1]})
    await family(host,'Omar')
    await expect(host.locator('[data-visit="45"]')).toContainText('Talk to Omar')
    await host.keyboard.press('f')
    await checkVisit(host)
    await expect(selected(host)).toContainText('Omar')
    await expect(action(host,'gift')).toContainText('Give Moonfruit')
    await action(host,'gift').click()
    await expect.poll(() => court(host)).toMatchObject({fruit:3, neri:0, omar:55, towns:[1]})
    // Wait for a guest frame at least as recent as the host's gift.
    const { tick } = await court(host)
    await guest.waitForFunction(at => (window as Client).courtFrame.tick >= at, tick)
    expect(await court(guest)).toMatchObject({fruit:1, neri:75, omar:0, spouse:144, towns:[0]})
  } finally {
    await guest.close()
    await host.close()
  }
})
