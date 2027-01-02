import { test, expect, type Page } from '@playwright/test'
import { pair, observe, act, fixture, state, stage, newPlayer, shot } from './players'

const saved = (p: Page) => p.evaluate(() => (localStorage.getItem('commander-chronicle') ?? '').split(','))
const tab = (p: Page, n: number) => p.locator('[data-book="group-' + n + '"]').click()
test('a clean notebook never reveals a hidden rival in either language', async ({ browser }) => {
  const p = await newPlayer(browser)
  await act(p, 'library').click()
  await expect(p.locator('.book-grid .known')).toHaveCount(0)
  await expect(p.locator('.book-grid .mystery').first()).toBeVisible()
  await expect(p.locator('.library')).not.toContainText('Beam UFO')
  await shot(p, 'notebook-blank-en')
  await tab(p, 3)
  await expect(p.locator('.book-grid .mystery')).toHaveCount(12)
  await act(p, 'language').click()
  await expect(p.locator('.book-grid .mystery')).toHaveCount(12)
  await expect(p.locator('.library')).toContainText('尚未遇见')
  await p.keyboard.press('Escape')
  await expect(p.locator('.library')).toHaveCount(0)
  await p.reload()
  await stage(p, 'home')
  await p.keyboard.press('l')
  await expect(p.locator('.book-grid .known')).toHaveCount(0)
  await p.close()
})

test('discovery follows each real camera, permits combat, survives results, rematch and reload', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
    battle.tick=60*1176
    battle.camps[1]=1760
    for(const i of [0,1])Object.assign(b.record[i],{losses:i?211:167,breach:{at:61112,posts:0,ground:20,attackers:100},empty:58444,setback:{at:65215,from:2,to:1,site:i}})
    const point=b.sites[3]
    h.x=point.x;h.y=point.y
    battle.army.command(h,'hold',battle.tick)
    battle.army.command(g,'hold',battle.tick)
    Object.assign(red,{era:3,phase:3,primary:'arcane',path:'mythic',secondary:'savage',points:228})
    Object.assign(blue,{era:1,phase:1,primary:'savage',points:100})
    Object.assign(b.units(0)[1],{merit:10,leaders:1,rescues:1,stands:1})
    Object.assign(b.units(1)[1],{merit:6,leaders:1})
    b.train(b.units(1)[3],'priest')
    b.wild.schedule('merchant',45)
  `,
  )
  await act(h, 'start').click()
  for (const p of [h, g]) await stage(p, 'game')
  await expect.poll(async () => (await state(h))?.tick ?? 0).toBeGreaterThan(60 * 1176 + 3)
  expect(await saved(h)).toContain('ferry')
  expect(await saved(h)).not.toContain('mythic')
  expect(await saved(h)).not.toContain('priest')
  expect(await saved(g)).not.toContain('savage')
  expect(await saved(g)).not.toContain('ferry')
  expect(await saved(g)).toContain('mythic')
  expect(await saved(g)).toContain('ferocity')
  await h.keyboard.press('l')
  await g.locator('#book-key').click()
  const book = (p: Page) => p.locator('#field-book')
  await expect(book(g)).toBeVisible()
  await expect(book(h)).toBeVisible()
  await expect(book(h)).toContainText('Live battle')
  await expect(book(h)).toContainText('Reed Ferry')
  const start = (await state(h)).heroes[0].x
  await h.keyboard.down('a')
  try {
    await h.keyboard.press('Space')
    await expect.poll(async () => (await state(h)).heroes[0].x).toBeLessThan(start - 55)
  } finally {
    await h.keyboard.up('a')
  }
  await expect(book(h)).toBeVisible()
  await expect(book(h)).not.toContainText('Mythic')
  await Promise.all([shot(h, 'notebook-live-en'), shot(g, 'notebook-live-zh')])
  await h.keyboard.press('b')
  await expect(book(h)).toBeHidden()
  await expect(h.locator('#office')).toBeVisible()
  await h.keyboard.press('l')
  await expect(book(h)).toBeVisible()
  await expect(h.locator('#office')).toBeHidden()
  await h.keyboard.press('Escape')
  await expect(book(h)).toBeHidden()
  await expect(h.locator('#veil')).toBeHidden()
  await g.keyboard.press('ArrowDown')
  await g.keyboard.press('ArrowRight')
  await expect(book(g)).toBeVisible()
  await g.keyboard.press('l')
  await expect(book(g)).toBeHidden()
  for (const p of [h, g])
    await expect(p.locator('#app')).toHaveAttribute('data-stage', 'end', { timeout: 29000 })
  // The fight continues while reading. Compare the recap to the final tally, including later casualties.
  const [blue, red] = (await state(h)).basin!.record!
  expect(blue.losses).toBeGreaterThanOrEqual(167)
  expect(red.losses).toBeGreaterThanOrEqual(211)
  await expect(h.locator('.turning')).toContainText(`You ${blue.losses} / Enemy ${red.losses}`)
  await expect(g.locator('.turning')).toContainText('预备兵首次耗尽')
  await expect(g.locator('.turning')).toContainText('训练营停产')
  for(const p of [h,g]){
    expect(await p.locator('.results').evaluate(el=>el.scrollHeight-el.clientHeight)).toBeLessThan(3)
    await expect(act(p,'again')).toBeInViewport()
  }
  await expect(h.locator('.captain')).toContainText('Elite')
  await expect(g.locator('.captain')).toContainText('老兵')
  await Promise.all([shot(h, 'notebook-result-en'), shot(g, 'notebook-result-zh')])
  await h.locator('#veil [data-act=library]').click()
  await g.locator('#veil [data-act=library]').click()
  await expect(h.locator('#build-launch')).toBeHidden()
  await expect(h.locator('.book-heading')).toContainText('Main camp')
  await tab(h, 2)
  await tab(g, 0)
  await h.locator('[aria-label="Reed Ferry"]').click()
  await g.locator('[aria-label="巨龙"]').click()
  await expect(h.locator('.page-copy')).toContainText('4s')
  await expect(h.locator('.page-copy')).toContainText('Contest')
  await expect(g.locator('.page-copy')).toContainText('龙蛋')
  await expect(g.locator('.page-copy')).toContainText('反制')
  await Promise.all([shot(h, 'notebook-ferry-en'), shot(g, 'notebook-dragon-zh')])
  await h.keyboard.press('Escape')
  await g.locator('[data-book=close]').click()
  await act(g, 'again').click()
  await act(h, 'again').click()
  for (const p of [h, g]) await stage(p, 'game')
  await expect.poll(async () => (await state(h)).round).toBe(2)
  expect((await state(h)).basin!.record).toBeUndefined()
  for (const team of (await state(h)).basin!.teams) {
    expect(team.primary).toBeNull()
    expect(team.research.used).toBe(0)
    expect(team.captain).toBe(-1)
  }
  await g.reload()
  await stage(g, 'game')
  expect(await saved(g)).toContain('mythic')
  expect(await saved(g)).toContain('dragon')
  expect(await saved(h)).not.toContain('mythic')
  await Promise.all([h.close(), g.close()])
})

test('the entire illustrated catalog has localized entries and no revealed names in an empty profile', async ({
  browser,
}) => {
  const p = await newPlayer(browser)
  const n = await p.evaluate(async () => {
    const src = '/src/game/memory.ts'
    const { topics } = await import(/* @vite-ignore */ src)
    localStorage.setItem('commander-chronicle', topics.join(','))
    return topics.length
  })
  expect(n).toBe(118)
  await p.reload()
  await stage(p, 'home')
  await p.keyboard.press('l')
  for (const cn of [false, true]) {
    if (cn) await act(p, 'language').click()
    const problems = await p.evaluate(async (cn) => {
      const src = '/src/view/reference.ts',
        all = '/src/game/memory.ts'
      const { topics } = await import(/* @vite-ignore */ all)
      const { topicTitle, entry } = await import(/* @vite-ignore */ src)
      const problems: string[] = []
      for (const k of topics) {
        const row = entry(k)
        for (const field of [topicTitle(k), row.source, row.effect, row.response, row.obtain]) {
          if (!field || field.includes('undefined') || /[\u3400-\u9fff]/.test(field) !== cn)
            problems.push(k + '/' + field)
        }
      }
      return problems
    }, cn)
    expect(problems).toEqual([])
    let total = 0
    for (let i = 0; i < 6; i++) {
      await tab(p, i)
      const buttons = p.locator('.book-grid button')
      total += await buttons.count()
      await expect(p.locator('.book-grid .mystery')).toHaveCount(0)
      await expect
        .poll(() =>
          buttons.evaluateAll((rows) =>
            rows
              .filter((el) => {
                const img = el.querySelector('img')
                return (
                  !img?.complete ||
                  !img.naturalWidth ||
                  el.scrollWidth > el.clientWidth + 1 ||
                  el.scrollHeight > el.clientHeight + 1
                )
              })
              .map((el) => el.textContent),
          ),
        )
        .toEqual([])
    }
    expect(total).toBe(n)
  }
  await p.close()
})

test('the most recent entry stays in view on opening and switching languages on a phone', async ({ browser }) => {
  const p = await newPlayer(browser)
  await p.setViewportSize({ width: 390, height: 844 })
  await p.evaluate(async () => {
    const src = '/src/game/memory.ts'
    const { shelves } = await import(/* @vite-ignore */ src)
    const troops = shelves.troops.filter((id: string) => id !== 'dragon')
    localStorage.setItem('commander-chronicle', [...troops, 'dragon'].join(','))
  })
  await act(p, 'library').click()
  const current = p.locator('.book-grid button[aria-pressed=true]')
  const close = p.locator('[data-book=close]')
  await expect(current).toHaveAccessibleName('Dragon')
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await act(p, 'language').click()
  await expect(current).toHaveAccessibleName('巨龙')
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await shot(p, 'notebook-phone-zh')
  await p.setViewportSize({ width: 844, height: 390 })
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await p.setViewportSize({ width: 320, height: 568 })
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await p.keyboard.press('PageDown')
  await expect(current).toBeInViewport({ ratio: 0.98 })
  await expect(close).toBeInViewport({ ratio: 1 })
  await expect(p.locator('.page-copy')).toBeInViewport({ ratio: 1 })
  await close.click()
  await expect(p.locator('.library')).toHaveCount(0)
  await p.close()
})
