import { expect, test, type Page } from '@playwright/test'
import { act, fight, fixture, observe, pair, shot, stage, state, signalFixture } from './players'
import { Button } from '../src/game/model'
import { RANKS } from '../src/game/skillRules'

// Both staged fights take place on open ground, clear of camps and wild guards.
const openGround = 0
const rankIV = `
  b.creatures=[]
  for (const s of [0,1]) {
    battle.army.command(battle.heroes[s], 'hold', battle.tick)
    Object.assign(b.teams[s],{mastery:3,renown:${RANKS[2]},horn:100,asset:'device',assetSlot:-1})
  }
`
// Keep the last part of the round available for the real combat lock,
// guest attack and rematch, however long preview and reload take.
const reviewClock = `
  const advance = battle.advance.bind(battle)
  const ready = battle.tick + 6
  let preview = true, horn = false, rejoined = false
  self.addEventListener('apply-styles', () => { preview = false }, { once: true })
  self.addEventListener('guest-horn', () => { horn = true }, { once: true })
  self.addEventListener('finish-round', () => { rejoined = true }, { once: true })
  battle.advance = (...args) => {
    if (preview && battle.tick >= ready) return
    if (!horn && battle.tick % 2 === 0 && blue.bashStyle === 'standard') return
    if (!rejoined && battle.tick % 2 === 0 && g.horn && !red.rallyStrike) return
    advance(...args)
  }
`
const skill = (p: Page, id: string) => p.locator('[data-skill=' + id + ']')
const choose = (p: Page, id: string) => p.locator('[data-bash=' + id + ']')
const inspect = (p: Page) => p.locator('#skill-info')
async function keyboardQ(p: Page) {
  await p.mouse.move(620, 320)
  await p.keyboard.press('i')
  await expect(inspect(p).locator('header kbd')).toHaveText('J')
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight')
  await expect(inspect(p).locator('header kbd')).toHaveText('Q')
}
async function bothStyles(host: Page) {
  return (await state(host)).basin!.teams.map((t) => t.bashStyle ?? 'standard')
}

test.describe('Bash review', () => {
  test.skip(!!process.env.PLAY_URL, 'needs dev starting positions')

  test('both seats preview freely, confirm separately, retain the choice across reload and reset on rematch', async ({
    browser,
  }) => {
    const { h, g } = await pair(browser, 100)
    try {
      await observe(h)
      await fixture(h, 'battle.tick=60*1162\n' + rankIV + reviewClock, openGround)
      await fight(h, g, /^0:/)
      await expect.poll(async () => (await state(h))?.tick ?? 0).toBeGreaterThan(60 * 1162 + 3)
      const apply = choose(h, 'apply')
      await skill(h, 'bash').hover()
      await expect(inspect(h)).toContainText('I to compare')
      await expect(inspect(h).locator('[data-bash]')).toHaveCount(0)
      await h.keyboard.press('i')
      await expect(inspect(h)).toHaveAttribute('data-picker', '', { timeout: 2000 })
      await choose(h, 'sweep').hover()
      await expect(choose(h, 'standard')).toHaveAttribute('aria-pressed', 'true')
      await choose(h, 'sweep').click()
      await h.keyboard.press('Escape')
      await expect(inspect(h)).toBeHidden()
      await h.keyboard.press('i')
      await expect(choose(h, 'standard')).toHaveAttribute('aria-pressed', 'true')
      await choose(h, 'sweep').click()
      await choose(h, 'next').focus()
      await h.keyboard.press('Enter')
      await expect(inspect(h).locator('header kbd')).toHaveText('E')
      await choose(h, 'open').click()
      await expect(apply).toBeDisabled()
      await choose(h, 'sweep').click()
      await expect(apply).toContainText('Apply Sweep')
      await expect(choose(h, 'standard')).toHaveAttribute('aria-current', 'true')
      await keyboardQ(g)
      await g.keyboard.press('ArrowUp')
      await expect(choose(g, 'thrust')).toHaveAttribute('aria-pressed', 'true')
      await expect(choose(g, 'apply')).toContainText('应用 突刺')
      await expect(choose(g, 'apply')).toBeEnabled()
      expect(await bothStyles(h)).toEqual(['standard', 'standard'])
      await Promise.all([shot(h, 'ce-bash-preview-en'), shot(g, 'ce-bash-preview-zh')])
      await signalFixture(h, 'apply-styles')
      await Promise.all([apply.click(), g.keyboard.press('Enter')])
      await expect.poll(() => bothStyles(h)).toEqual(['sweep', 'thrust'])
      await expect(skill(h, 'bash')).toContainText('Sweep')
      await expect(skill(g, 'bash')).toContainText('突刺')
      expect((await state(h)).heroes.map((a) => a.bash)).toEqual([0, 0])

      // Q still fires with I pinned. Applying during its combat lock does
      // not arm a delayed change, and WASD and Space still move the hero.
      await h.keyboard.press('q')
      await expect(skill(h, 'bash')).toHaveAttribute('data-state', 'cooling')
      await choose(h, 'standard').click()
      await expect(inspect(h).locator('time')).toHaveText(/^[1-5]s$/)
      await expect(apply).toBeDisabled()
      await h.keyboard.press('Enter')
      const x = (await state(h)).heroes[0].x
      await h.keyboard.down('d')
      try {
        await h.keyboard.press('Space')
        await expect.poll(async () => (await state(h)).heroes[0].x).toBeGreaterThan(x + 55)
      } finally {
        await h.keyboard.up('d')
      }
      await expect(apply).toBeEnabled({ timeout: 12500 })
      expect(await bothStyles(h)).toEqual(['sweep', 'thrust'])
      await h.keyboard.press('Enter')
      await expect.poll(() => bothStyles(h)).toEqual(['standard', 'thrust'])

      // Catch up to the host before sending R so a stale press isn't discarded.
      await expect(g.locator('.timer')).toHaveText(await h.locator('.timer').innerText())
      // Auto may spend the same light opening. With no nearby targets,
      // tap J into empty space to spend it without losing the E pickup.
      await expect(skill(g, 'horn')).toHaveAttribute('data-state', 'ready')
      await g.keyboard.press('r')
      await signalFixture(h, 'guest-horn')
      await expect(skill(g, 'attack').locator('i')).toHaveText('+1')
      await expect(skill(g, 'rush')).toHaveAttribute('data-state', 'loaded')
      await g.keyboard.press('j')
      await expect(skill(g, 'attack').locator('i')).toBeEmpty({ timeout: 3000 })
      await expect(skill(g, 'rush')).toHaveAttribute('data-state', 'loaded')
      await g.keyboard.press('ArrowDown')
      await expect(choose(g, 'standard')).toHaveAttribute('aria-pressed', 'true')
      await g.reload()
      await stage(g, 'game')
      await expect(skill(g, 'bash')).toContainText('突刺')
      await expect(inspect(g)).toBeHidden()
      await keyboardQ(g)
      await expect(choose(g, 'thrust')).toHaveAttribute('aria-pressed', 'true')
      await expect(choose(g, 'apply')).toBeDisabled()
      await signalFixture(h, 'finish-round')
      for (const p of [h, g])
        await expect(p.locator('#app')).toHaveAttribute('data-stage', 'end', { timeout: 45_000 })
      await act(g, 'again').click()
      await act(h, 'again').click()
      for (const p of [h, g]) await stage(p, 'game')
      await expect.poll(async () => (await state(h)).round).toBe(2)
      await expect(g.locator('.timer')).toHaveText(/^19:/)
      expect(await bothStyles(h)).toEqual(['standard', 'standard'])
      await expect(skill(g, 'bash')).toContainText('盾击')
      await expect(inspect(g)).toBeHidden()
      await keyboardQ(g)
      await g.keyboard.press('ArrowDown')
      await expect(inspect(g)).toContainText('III 级解锁')
      await expect(choose(g, 'apply')).toBeDisabled()
    } finally {
      await Promise.all([h.close(), g.close()])
    }
  })

  test('a lethal hit discards the draft, leaves soldiers alone and restores only the confirmed style', async ({
    browser,
  }) => {
    const { h, g } = await pair(browser, 100)
    try {
      await observe(h)
      await fixture(
        h,
        rankIV +
          `
        Object.assign(h,{x:1170,y:800})
        Object.assign(g,{x:1430,y:800,hp:10})
      `,
        openGround,
      )
      await fight(h, g)
      await keyboardQ(g)
      await g.keyboard.press('ArrowUp')
      await expect(choose(g, 'apply')).toBeEnabled()
      await g.keyboard.press('Enter')
      await expect(skill(g, 'bash')).toContainText('突刺')
      await choose(g, 'sweep').click()
      await expect(choose(g, 'sweep')).toHaveAttribute('aria-pressed', 'true')
      const life = (await state(h)).heroes[1].life
      await h.locator('#hud [data-act=auto]').click()
      await h.keyboard.down('d')
      try {
        await expect.poll(async () => (await state(h)).heroes[1].back, { timeout: 8000 }).toBeGreaterThan(0)
      } finally {
        await h.keyboard.up('d')
      }
      await expect(inspect(g).locator('[data-bash]')).toHaveCount(0)
      await expect(skill(g, 'bash')).not.toContainText('突刺')
      await expect(skill(g, 'rush')).toBeDisabled()
      expect((await state(h)).heroes[1].slot).toBeGreaterThanOrEqual(0)
      expect(await bothStyles(h)).toEqual(['standard', 'thrust'])
      await shot(g, 'ce-bash-takeover')
      await expect(skill(g, 'bash')).toContainText('突刺', { timeout: 36_000 })
      expect((await state(h)).heroes[1].life).toBeGreaterThan(life)
      if (!(await inspect(g).isVisible())) await g.keyboard.press('i')
      await expect(choose(g, 'thrust')).toHaveAttribute('aria-pressed', 'true')
      await g.keyboard.press('Enter')
      await expect(choose(g, 'apply')).toBeDisabled()
      expect(await bothStyles(h)).toEqual(['standard', 'thrust'])
      await shot(g, 'ce-bash-return')
    } finally {
      await Promise.all([h.close(), g.close()])
    }
  })
})

// The parry window is shorter than a round trip on a software renderer.
// Run the first clash on one tick once the real J tap and K hold arrive.
// Preserve the two short-lived HUD cues on even, publishable ticks.
const parryClock = `
  const advance = battle.advance.bind(battle)
  let rally = false, read = false
  self.addEventListener('sound-horn', () => { rally = true }, { once: true })
  self.addEventListener('read-contact', () => { read = true }, { once: true })
  battle.advance = (...args) => {
    const guard = battle.inputs[1].held & ${Button.block}
    if (battle.tick === 60 && (!battle.seats[0].click || battle.inputs[0].held & ${Button.attack} || !guard)) return
    if (battle.tick % 2 === 0) {
      if (red.riposte && (!rally || red.rallyStrike) && (guard || !battle.inputs[1].dx)) return
      if (!read && battle.releases.some(v => v.side === 1 && v.technique)) return
    }
    advance(...args)
  }
`

for (const rally of [false, true]) {
  const task = rally ? 'a push and a Rally hit' : 'rank II and a push before R'
  test('Auto on the guest turns a real parry into ' + task + ' without opening I', async ({ browser }) => {
    test.skip(!!process.env.PLAY_URL, 'needs a dev encounter')
    const { h, g } = await pair(browser, 100)
    try {
      await observe(h)
      await fixture(
        h,
        `
      b.creatures=[]
      battle.army.command(g,'hold',battle.tick)
      ${rally ? `Object.assign(red,{mastery:3,renown:${RANKS[2]},horn:100})` : `red.renown=${RANKS[0] - 3}`}
      red.plan.weapon='spear'
      blue.plan.weapon='bow'
      Object.assign(g,{x:1355,y:800,dir:Math.PI,weapon:'spear'})
      Object.assign(h,{x:1100,y:800,dir:0,weapon:'bow'})
      battle.army.command(h,'hold',battle.tick)
      // Three ordinary cavalry hold a compact file between the archer
      // and the approaching spearman. Neither commander starts in it.
      for (let i=0;i<3;i++){
        const y=(i-1)*24
        Object.assign(b.units(0)[i],{kind:'cavalry',hp:67,x:1210,y:800+y,formation:{x:110,y}})
      }
      ${parryClock}
    `,
        openGround,
      )
      await fight(h, g)
      await expect(inspect(g)).toBeHidden()
      const charge = skill(g, 'attack').locator('i')
      // The shooter taps J. The other player's K catches the arrow, then
      // At IV, R also primes an extra target. Release guard and walk forward.
      await Promise.all([g.keyboard.down('k'), h.keyboard.press('j')])
      try {
        await expect(charge).toHaveText('↪', { timeout: 2000 })
        if (rally) {
          await g.keyboard.press('r')
          await signalFixture(h, 'sound-horn')
          await expect(charge).toHaveText('↪+1', { timeout: 1000 })
        }
        await shot(g, rally ? 'ce-auto-primed' : 'ce-auto-promotion')
        await g.keyboard.down('a')
      } finally {
        await g.keyboard.up('k')
      }
      try {
        const release = await h.waitForFunction(
          (technique) =>
            window.observedBattle.releases.find((v) => v.side === 1 && v.technique === technique),
          rally ? 3 : 1,
          { timeout: 3000 },
        )
        const hit = await release.jsonValue()
        expect(hit?.variant).toBe('slash')
        expect(hit?.riposte).toBeTruthy()
        if (rally) {
          expect(hit?.secondary).toBeTruthy()
          expect(hit!.secondary).not.toEqual(hit!.riposte)
        } else {
          const t = (await state(h)).basin!.teams[1]
          expect(t.mastery).toBe(1)
          expect(t.promotions?.[0].slice(1)).toEqual([3, 'parry'])
          expect(t.horn).toBeLessThan(100)
          expect(hit?.secondary).toBeUndefined()
        }
        // Two regular 51-point contacts, plus one half-power contact at IV.
        expect(hit!.amount).toBe(rally ? 128 : 102)
        await expect(g.locator('.fighter .next-action')).toHaveText(
          rally ? '击退 · 追加命中' : '反击 · 已击退',
          { timeout: 1200 },
        )
        await expect(g.locator('.fighter .next-action')).toBeVisible({ timeout: 500 })
        await shot(g, rally ? 'ce-auto-contact' : 'ce-auto-riposte')
      } finally {
        await g.keyboard.up('a')
      }
      await signalFixture(h, 'read-contact')
      await expect(charge).toBeEmpty()
      if (!rally) {
        const why = g.locator('.fighter .promotion')
        await expect(why).toContainText('招架 +3', { timeout: 2700 })
        await expect(why).toBeVisible()
        await shot(g, 'ce-auto-cause')
      }
      await expect(act(g, 'auto')).toHaveAttribute('aria-pressed', 'true')
      await expect(inspect(g)).toBeHidden()
      expect(await bothStyles(h)).toEqual(['standard', 'standard'])
    } finally {
      await Promise.all([h.close(), g.close()])
    }
  })
}
