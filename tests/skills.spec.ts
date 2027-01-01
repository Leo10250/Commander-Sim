import { test, expect, type Page } from '@playwright/test'
import { pair, fixture, fight, shot, stage, act, setSize, signalFixture } from './players'
import { RETURN_TIME } from '../src/game/model'
import { RANKS } from '../src/game/skillRules'

const button = (p: Page, id: string) => p.locator('[data-skill=' + id + ']')
const tip = (p: Page) => p.locator('#skill-info')
async function inspect(p: Page, tag: string) {
  const skills = p.locator('.skill-name')
  await expect(skills).toHaveCount(6)
  for (const s of await skills.all()) {
    await expect(s).not.toBeEmpty()
    expect(await s.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThan(2)
  }
  await p.keyboard.press('i')
  await expect(tip(p)).toBeVisible()
  for (const [index, key] of ['J', 'K', 'Space', 'Q', 'E', 'R'].entries()) {
    if (index) await p.keyboard.press('ArrowRight')
    if (key !== 'Space') await expect(tip(p).locator('header kbd')).toHaveText(key)
    if (key === 'J') await expect(tip(p).locator('header')).toContainText(/Left-click|鼠标左键/)
    await expect(tip(p).locator('p').first()).not.toBeEmpty()
    const box = await tip(p).boundingBox()
    // The former centered card overlapped the takeover zone. Details now
    // share the left rail, clear of both the fighter and command buttons.
    const v = p.viewportSize()!
    expect(box!.x).toBeGreaterThan(0)
    expect(box!.x + box!.width).toBeLessThan(v.width * 0.32)
    expect(box!.y).toBeGreaterThan(0)
    const orders = await p.locator('.orders').boundingBox()
    expect(box!.y + box!.height).toBeLessThan(orders!.y)
    expect(await tip(p).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2)
    if (index === 0 || index === 3 || index === 4 || index === 5) await shot(p, 'v1-skills-' + tag + '-' + key)
  }
  await p.keyboard.press('Escape')
  await stage(p, 'game')
  await expect(tip(p)).toBeHidden()
}
test('all six actions have names and focused and pointer cards, with live cooldowns in practice', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 1152, height: 720 })
  await p.goto('./')
  await act(p, 'solo').click()
  await setSize(p, 100)
  await p.selectOption('[data-pick=weapon]', 'bow')
  await p.selectOption('[data-pick=specialty]', 'assassin')
  await act(p, 'auto').click()
  await act(p, 'start').click()
  await expect(p.locator('.timer')).toHaveText(/^19:/)
  await expect(button(p, 'attack')).toContainText('Shoot')
  await p.keyboard.press('-')
  await p.keyboard.press('-')
  await inspect(p, 'keyboard')
  await button(p, 'dash').hover()
  await expect(tip(p)).toContainText('0.24s')
  await p.keyboard.press('Space')
  await expect(p.locator('.energy b')).toHaveText(/^\d{1,2}$/)
  await p.mouse.move(180, 300)
  await button(p, 'horn').focus()
  await expect(tip(p)).toContainText('Charge')
  await button(p, 'bash').focus()
  await p.keyboard.press('q')
  await expect(button(p, 'bash')).toHaveAttribute('data-state', 'cooling')
  await expect(tip(p)).toContainText('2.28s')
  await shot(p, 'v1-skilled-assassin')
})
test('telemetry shows mastery, specialty, one-use E, takeover, horn, return and both languages', async ({
  browser,
}) => {
  test.skip(!!process.env.PLAY_URL, 'requires dev fixture')
  // The full respawn countdown starts after both players inspect their cards.
  test.setTimeout(test.info().timeout + RETURN_TIME * 1000)
  const { h, g } = await pair(browser, 100)
  await fixture(
    h,
    `
    b.creatures=[]
    Object.assign(blue,{mastery:3,renown:${RANKS[2]},horn:100,asset:'emitter',assetSlot:-1})
    Object.assign(red,{mastery:3,renown:${RANKS[2]},horn:100,asset:'device',assetSlot:-1})
    Object.assign(red.plan,{specialty:'ranger',weapon:'bow'})
    g.weapon='bow'
    self.addEventListener('defeat-guest', () => battle.hitHero(g,h,9000,0,'heavy'), {once:true})
  `,
  )
  await h.setViewportSize({ width: 1920, height: 1080 })
  await fight(h, g)
  for (let i = 0; i < 7; i++) {
    await Promise.all([h.keyboard.press('='), g.keyboard.press('-')])
  }
  await Promise.all([inspect(h, 'host'), inspect(g, 'guest')])
  await button(h, 'bash').hover()
  await expect(tip(h)).toContainText('Guardian')
  await expect(tip(h)).toContainText('42 damage')
  await expect(tip(h)).toContainText('Cooldown 3s')
  await button(h, 'rush').hover()
  await expect(tip(h)).toContainText('UFO emitter')
  await expect(tip(h)).toContainText('Troops 58')
  await expect(tip(h)).toContainText('Hero 138')
  await expect(tip(h)).toContainText('Buildings 156')
  await expect(tip(h)).toContainText('Cooldown 6s')
  await h.keyboard.press('e')
  await expect(tip(h)).not.toContainText('UFO emitter')
  await h.keyboard.press('r')
  await expect(button(h, 'horn')).toHaveAttribute('data-state', 'cooling')
  await button(g, 'rush').hover()
  await expect(tip(g)).toContainText('古代装置')
  await expect(tip(g)).toContainText('游侠')
  await expect(tip(g)).toContainText('士兵 26')
  await expect(tip(g)).toContainText('统帅 62')
  // A wall-clock hit can expire the entire takeover while slow clients are
  // still inspecting skills. Trigger it with the guest's E card still open.
  await signalFixture(h, 'defeat-guest')
  await expect(tip(g)).toContainText('所接管的士兵')
  await expect(tip(g)).toBeVisible()
  await expect(button(g, 'rush')).toBeDisabled()
  await expect(button(g, 'horn')).toBeDisabled()
  await button(g, 'attack').hover()
  await expect(tip(g)).toContainText('士兵只能普通攻击')
  await shot(g, 'v1-takeover-guest')
  await button(g, 'rush').hover()
  await expect(tip(g)).toContainText('古代装置', { timeout: 36000 })
  await expect(button(g, 'rush')).toBeEnabled()
  await expect(tip(g)).toBeVisible()
  await shot(g, 'v1-return-guest')
  await Promise.all([h.close(), g.close()])
})
