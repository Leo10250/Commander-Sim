import { test, expect } from '@playwright/test'
import { atlas, configureWorld } from '../src/game/atlas'
import { ECONOMY } from '../src/game/content'
import { economicPoint } from '../src/game/map'
import { CAMPS, homeSign, SIDES, WAVE_PERIOD } from '../src/game/model'
import { pair, fight, shot, fixture, observe, state } from './players'

// Blue's army is holding a distant outpost. The red captain has knocked
// down the home bastion and can scout the camp without taking roof volleys.
const seed = 138
function raid() {
  configureWorld(seed)
  const training = ECONOMY.indexOf('training')
  const plots = SIDES.map((s) => ({
    village: economicPoint(atlas.sites[s], training, false, s),
    home: economicPoint(CAMPS[s], training, true, s),
    barracks: economicPoint(CAMPS[s], ECONOMY.indexOf('barracks'), true, s),
  }))
  return `
    b.creatures=[]
    const plots=${JSON.stringify(plots)}
    for(const s of [0,1]){
      b.sites[s].owner=s
      b.land.add(s,s,'training',plots[s].village,true)
      b.land.add(s,-1,'training',plots[s].home,true)
      b.land.add(s,-1,'barracks',plots[s].barracks,true)
      battle.army.reserves[s]=0
      for(const u of b.units(s).slice(0,5)){u.hp=0;battle.fallen(u)}
    }
    b.land.hit(b.buildings.find(p=>p.owner===0 && p.kind==='bastion'),5000,1)
    // A newly captured outpost would automatically become the rally.
    b.sites[4].owner=0
    const {x,y}=b.sites[4]
    for(const u of b.units(0))if(u.hp){u.x+=x-h.x;u.y+=y-h.y}
    Object.assign(h,{x,y})
    for(const hero of [h,g])battle.army.command(hero,'hold',battle.tick)
    Object.assign(g,{x:${CAMPS[0].x - homeSign(0) * 160},y:${CAMPS[0].y}})
  `
}

for (const n of [40, 100, 250])
  test('host stores recruits and sends a safe delayed wave in both languages at ' + n, async ({ browser }) => {
    const { h, g } = await pair(browser, n)
    await observe(h)
    await fixture(h, raid(), seed)
    await fight(h, g)
    const ours = h.locator('#supply-info'),
      theirs = g.locator('#supply-info')
    await expect(h.locator('.team.red .supply')).toBeHidden()
    await expect(h.locator('.team.red #field-intel')).toBeVisible()
    await h.keyboard.press('z')
    const enemySupply = g.locator('.team.blue .supply')
    await enemySupply.click()
    const rate = n * 0.08
    const cap = Math.floor(n * 1.2)
    for (const p of [h, g]) {
      const card = p.locator('#supply-info')
      await expect(card).toBeVisible()
      await expect(card).toContainText(p === h ? 'Blue · Recruitment & waves' : '蓝方 · 征兵与增援')
      await expect(card).toContainText('2 · +' + rate + (p === h ? '/min' : '/分'))
      await expect(card).toContainText(n - 5 + ' / ' + cap)
      const box = await card.boundingBox()
      const score = await p.locator('.scoreboard').boundingBox()
      expect(box!.y).toBeGreaterThan(score!.y + score!.height)
      expect(box!.x + box!.width).toBeLessThanOrEqual(p.viewportSize()!.width)
    }
    await expect(ours).toContainText('Rear road')
    await expect(theirs).toContainText('后方道路')
    await shot(h, 'v1-' + n + '-supply-host')
    await shot(g, 'v1-' + n + '-supply-guest')

    // At 40 the first recruit waits in storage for only 1.25 seconds.
    const [stored] = await Promise.all([
      h.waitForFunction(() => {
        const f = window.observedBattle
        const q = f.basin!.teams[0].supply
        return f.reserves[0] > 0 && { count: f.count[0], spent: q.produced - f.reserves[0], sent: q.sent }
      }),
      expect(ours).toContainText('Last wave', { timeout: 28000 }),
    ])
    expect(await stored.jsonValue()).toEqual({ count: n - 5, spent: 0, sent: 0 })
    const amount = Math.floor((rate * WAVE_PERIOD) / 60)
    const wave = await state(h)
    for (const s of SIDES) {
      const q = wave.basin!.teams[s].supply
      expect(q).toMatchObject({ active: 2, at: WAVE_PERIOD * 60, sent: amount, forward: 0, back: s ? 0 : amount })
      expect(wave.reserves[s]).toBe(q.produced - amount)
      expect(wave.count[s]).toBe(n - 5 + amount)
    }
    await expect(theirs).toContainText('后方道路 +' + amount)
    await expect(ours).toContainText('Rear road +' + amount)
    for (const card of [ours, theirs]) await expect(card).toContainText(n - 5 + amount + ' / ' + cap)
    await shot(g, 'v1-' + n + '-arrival-guest')
    await h.keyboard.press('Escape')
    await g.keyboard.press('z')
    await expect(theirs).toContainText('红方')
    await expect(theirs).toContainText('主营 +' + amount)
    await g.keyboard.press('z')
    for (const e of [ours, theirs]) await expect(e).toBeHidden()

    // Retreat west from the scouted camp. Losing sight must dismiss
    // an already-open report as well as hiding its scoreboard button.
    await enemySupply.click()
    await expect(theirs).toContainText('蓝方')
    await g.keyboard.down('a')
    try {
      await expect(g.locator('.team.blue #field-intel')).toBeVisible()
    } finally {
      await g.keyboard.up('a')
    }
    await expect(enemySupply).toBeHidden()
    await expect(theirs).toBeHidden({ timeout: 2000 })
    await expect(theirs).toBeEmpty()
    await expect(enemySupply).toHaveAttribute('aria-expanded', 'false')
    await g.keyboard.press('z')
    await expect(theirs).toBeVisible()
    await expect(theirs).toContainText('红方 · 征兵与增援')
    await Promise.all([g.close(), h.close()])
  })
