import { test, expect } from '@playwright/test'
import { pair, fight, shot, fixture } from './players'

for (const n of [40, 100, 250])
  test('host stores recruits and sends a safe delayed wave in both languages at ' + n, async ({ browser }) => {
    const { h, g } = await pair(browser, n)
    await fixture(
      h,
      `
    b.creatures=[]
    for(const s of [0,1]){
      const side=b.teams[s], pos=b.sites[s]
      pos.owner=s
      b.land.add(s,s,'barracks',{x:pos.x,y:pos.y+120},true)
      b.land.add(s,-1,'barracks',{x:s?3000:320,y:1080},true)
      b.land.add(s,-1,'training',{x:s?2950:370,y:1280},true)
      battle.army.reserves[s]=0
      for(const u of b.units(s).slice(0,5)){u.hp=0;battle.fallen(u)}
    }
    // Reserve production starts at zero. The guest threatens the host's camp.
    Object.assign(g,{x:255,y:930})
  `,
    )
    await fight(h, g)
    const ours = h.locator('#supply-info'),
      theirs = g.locator('#supply-info')
    await h.keyboard.press('z')
    await g.locator('.team.blue .supply').click()
    for (const el of [ours, theirs]) {
      await expect(el).toBeVisible()
      await expect(el).toContainText('+' + n * 0.08)
      await expect(el).toContainText(n - 5 + ' / ' + Math.floor(n * 1.2))
    }
    for (const p of [h, g]) {
      const box = await p.locator('#supply-info').boundingBox()
      const score = await p.locator('.scoreboard').boundingBox()
      expect(box!.y).toBeGreaterThan(score!.y + score!.height)
      expect(box!.x + box!.width).toBeLessThanOrEqual(p.viewportSize()!.width)
    }
    await expect(ours).toContainText('Rear road')
    await expect(theirs).toContainText('后方道路')
    await shot(h, 'v1-' + n + '-supply-host')
    await shot(g, 'v1-' + n + '-supply-guest')
    await expect(ours).toContainText('Last wave', { timeout: 28000 })
    const amount = Math.floor((n * 0.08) / 3)
    await expect(theirs).toContainText('后方道路 +' + amount)
    await expect(ours).toContainText('Rear road +' + amount)
    await shot(g, 'v1-' + n + '-arrival-guest')
    await h.keyboard.press('Escape')
    await g.keyboard.press('z')
    await expect(theirs).toContainText('红方')
    await g.keyboard.press('z')
    for (const e of [ours, theirs]) await expect(e).toBeHidden()
    await Promise.all([g.close(), h.close()])
  })
