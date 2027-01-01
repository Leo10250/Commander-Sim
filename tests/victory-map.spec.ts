import { expect, test, type Page } from '@playwright/test'
import { configureWorld } from '../src/game/atlas'
import { CAMPS, FIELD } from '../src/game/model'
import { CAMP_BOW_RANGE } from '../src/game/perimeter'
import { act, fixture, newPlayer, shot, signalFixture, stage } from './players'

async function selectKeep(page: Page, selector = '#overview canvas') {
  const canvas = page.locator(selector)
  await expect(canvas).toBeVisible()
  const box = (await canvas.boundingBox())!
  await canvas.click({ position: {
    x: box.width * CAMPS[1].x / FIELD.width,
    y: box.height * CAMPS[1].y / FIELD.height,
  } })
}

// Inspect a live redraw. A correct sidebar alone does not prove the chart
// or minimap dropped their separate camp glyphs and danger circles.
async function paint(page: Page, mini = false) {
  return page.locator(mini ? '.mini > canvas' : '#overview canvas').evaluate(async (el: HTMLCanvasElement, p) => {
    const g = el.getContext('2d')!
    const { fillRect, fillText, ellipse } = g
    const scale = g.getTransform().a, x = p.x * el.width / scale, y = p.y * el.height / scale
    const labels: Record<string, string> = {}, squares = new Set<string>()
    let risk = false, frames = 0
    g.fillRect = function (u,v,w,h) {
      if (w >= el.width / scale - 1) frames++
      if (Math.abs(u+w/2-x) < 1 && Math.abs(v+h/2-y) < 1 && w === h)
        squares.add(this.fillStyle + '/' + w)
      fillRect.call(this,u,v,w,h)
    }
    g.fillText = function (text,u,v,max) {
      labels[text] = String(this.fillStyle)
      fillText.call(this,text,u,v,max)
    }
    g.ellipse = function (u,v,rx,ry,a,b,c,reverse) {
      if (Math.abs(u-x) < 1 && Math.abs(v-y) < 1 && Math.abs(rx-p.range*el.width/scale) < 1) risk = true
      ellipse.call(this,u,v,rx,ry,a,b,c,reverse)
    }
    try {
      for (let i=0; i<90 && !frames; i++) await new Promise(requestAnimationFrame)
      return { labels, risk, squares: [...squares], frames }
    } finally {
      Object.assign(g,{ fillRect, fillText, ellipse })
    }
  }, { x: CAMPS[1].x/FIELD.width, y: CAMPS[1].y/FIELD.height, range: CAMP_BOW_RANGE/FIELD.width })
}

test('A live capture replaces both map markers for the two rulers, preserving death and partner pins', async ({ browser }) => {
  test.skip(!!process.env.PLAY_URL, 'Local siege checkpoint')
  const h = await newPlayer(browser), g = await newPlayer(browser, true)
  try {
    configureWorld(351, true, true)
    await fixture(h, `
      const camp=${JSON.stringify(CAMPS[1])}
      // Leave a second landmark in both charts for arrow-key navigation.
      for (const hero of [h,battle.partner]) Object.assign(hero,{x:b.sites[0].x,y:b.sites[0].y})
      b.survey[0].refresh(b,0)
      for (const [seat,hero] of [h,battle.partner].entries())
        Object.assign(hero,{x:camp.x+(seat?230:-300),y:camp.y-120,invuln:999,lastDeath:{...camp}})
      b.survey[0].refresh(b,0)
      self.addEventListener('take-keep',()=>{
        battle.exposed[1]=true
        battle.campHit(1,90000,battle.partner,1)
      },{once:true})
    `, 351)
    await act(h,'expedition').click()
    await act(h,'kingdoms').click()
    await act(g,'join').click()
    await g.locator('#code').fill(await h.locator('#room-code').innerText())
    await g.locator('#codeform button').click()
    await act(g,'ready').click()
    await act(h,'start').click()
    for (const p of [h,g]) {
      await stage(p,'game')
      await expect(p.locator('#road-goal')).toBeVisible()
      await p.keyboard.press('Tab')
      await expect(p.locator('.command-sites button').first()).toBeAttached()
      await p.keyboard.press('Tab')
      await p.keyboard.press('m')
      await selectKeep(p)
      await expect(p.locator('#destination')).toHaveText(p === h ? 'Enemy camp' : '敌方主营')
    }
    expect((await paint(h)).risk).toBe(true)
    expect((await paint(g,true)).squares).toContain('#ff735d/20')
    await signalFixture(h,'take-keep')
    for (const p of [h,g]) {
      const name = p === h ? "King's Keep" : '王城'
      await expect(p.locator('#destination')).toHaveText(name)
      await expect(p.locator('#victory-banner')).toBeHidden()
      await expect(p.locator('.chart-control')).toContainText(p === h ? 'Partner kingdom' : '你的城镇')
      await shot(p,p === h ? 'keep-map-host' : 'keep-map-guest')
      const chart = await paint(p), mini = await paint(p,true)
      expect(chart.labels[name]).toBe('#ffeb52')
      expect(chart.labels[p === h ? 'Last death' : '上次阵亡']).toBeTruthy()
      expect(chart.labels[p === h ? '2P · Partner' : '1P · 队友']).toBeTruthy()
      expect(Object.keys(chart.labels).join()).not.toMatch(/Enemy camp|敌方主营/)
      expect(chart.risk || mini.risk).toBe(false)
      expect(mini.squares).not.toContain('#ff735d/20')
      expect(mini.squares).toContain('#ffe42b/8')
      await p.keyboard.press('ArrowRight')
      await expect(p.locator('#destination')).not.toHaveText(name)
      expect((await paint(p)).labels[name]).toBe('#ffeb52')
      await p.keyboard.press('ArrowLeft')
      await expect(p.locator('#destination')).toHaveText(name)
      if (p === g) {
        await p.setViewportSize({width:390,height:844})
        await shot(p,'keep-map-mobile')
        await selectKeep(p)
        await expect(p.locator('#destination')).toHaveText(name)
        const mobile = await paint(p)
        expect(mobile.labels[name]).toBe('#ffeb52')
        expect(mobile.labels['上次阵亡']).toBeTruthy()
        expect(mobile.labels['1P · 队友']).toBeTruthy()
        await p.setViewportSize({width:1280,height:800})
      }
      await p.keyboard.press('m')
      await expect(p.locator('#victory-banner')).toBeVisible()
      await p.keyboard.press('n')
      await selectKeep(p,'.realm-map canvas')
      await expect(p.locator('.town-title strong')).toHaveText(name)
      await p.keyboard.press('Tab')
      const target = p.locator('.command-sites button').filter({ hasText:name })
      await expect(target).toBeVisible()
      await expect(target).toContainText('2P')
    }
  } finally {
    await Promise.all([h.close(),g.close()])
  }
})
