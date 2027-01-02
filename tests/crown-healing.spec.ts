import { expect, test } from '@playwright/test'
import { act, fixture, newPlayer, shot, stage } from './players'

for (const cn of [true, false]) {
  test('The Crown offers one heal and never promises permanent health · ' + (cn ? 'zh' : 'en'), async ({ browser }) => {
    test.skip(!!process.env.PLAY_URL, 'Local grave checkpoint')
    const p = await newPlayer(browser, cn)
    try {
      await fixture(p, `
        const u = b.journey.unliving
        u.view.graves.length = 0
        u.crown.take(h)
        if (!u.rite(false,'throne')) throw new Error('The Crown must be accepted before invoking it')
        Object.assign(u.crown.view, { stage: 4, raised: 15 })
        for (let i = 0; i < 9; i++) u.remember(h, 'pike')
        h.invuln = 999
      `, 351)
      await act(p, 'solo').click()
      await act(p, 'start').click()
      await stage(p, 'game')
      await expect(p.locator('#road-use')).toBeVisible()
      await p.keyboard.press('f')
      const choice = p.locator('.road-event [data-option]').filter({ hasText: cn ? '安息并治疗一次' : 'heal once' })
      await expect(choice).toBeVisible()
      await expect(choice).toHaveAttribute('aria-pressed', 'false')
      const detail = choice.locator('small')
      await expect(detail).toContainText(cn
        ? /自身已满血.*士兵.*恢复 135.*亡军.*288/
        : /at full HP.*soldiers recover up to 135 HP.*undead up to 288/)
      await expect(detail).not.toContainText(/\+\s*\d|生命上限|Max HP/i)
      await shot(p, cn ? 'crown-heal-zh' : 'crown-heal-en')
      await choice.click()
      await expect(choice).toHaveAttribute('aria-pressed', 'true')
      await expect(p.locator('#road-modal')).toContainText(cn ? '消耗 9 具遗骸' : 'Uses 9 graves')
    } finally {
      await p.close()
    }
  })
}
