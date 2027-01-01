import { test, expect } from '@playwright/test'
import { pair, fight, shot, fixture, observe, state } from './players'

test('both players preview and raise a full village enclosure and cross their gates', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   for(const s of [0,1]){
     const pos=b.sites[s]
     pos.owner=s
     Object.assign(battle.heroes[s],{x:s?2225:1095,y:809})
     for(const u of b.units(s).slice(0,6))Object.assign(u,{x:pos.x,y:pos.y+u.slot*18})
   }
 `,
  )
  await fight(h, g)
  for (const p of [h, g]) await expect(p.locator('#defense-map')).toBeVisible()
  await shot(h, 'v1-gate-plan-en')
  await shot(g, 'v1-gate-plan-zh')
  for (const p of [h, g]) await p.keyboard.press('f')
  const segments = async () => (await state(h)).basin!.buildings.filter((q) => q.span !== undefined)
  await expect.poll(async () => (await segments()).length).toBe(2)
  await shot(g, 'v1-gate-site-zh')
  await expect
    .poll(async () => (await segments()).filter((v) => v.progress === 1).length, { timeout: 28000 })
    .toBe(22)
  await shot(h, 'v1-gate-ring-en')
  await shot(g, 'v1-gate-ring-zh')
  await h.keyboard.down('a')
  await g.keyboard.down('d')
  await expect
    .poll(async () => (await state(h)).heroes.every((v, s) => (s ? v.x > 2265 : v.x < 1055)))
    .toBe(true)
  await Promise.all([h.close(), g.close()])
})
test('hostile guest dash stops, a direct weapon opens a gap and the owner rebuilds', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  for(const s of [0,1]){
    battle.army.reserves[s]=0
    for(const u of b.units(s))u.hp=0
  }
  b.sites[0].owner=0
  const door=b.land.add(0,0,'gate',{x:1095,y:809},true)
  door.hp=68
  Object.assign(b.units(0)[0],{hp:42,x:905,y:780})
  Object.assign(h,{x:948,y:809})
  Object.assign(g,{x:1195,y:809})
 `,
  )
  await fight(h, g)
  const gate = async () => (await state(h)).basin!.buildings.find((q) => q.span === 0)!
  await g.locator('#hud [data-act=auto]').click()
  expect((await gate()).hp).toBe(68)
  await g.keyboard.down('a')
  await g.keyboard.press('Space')
  await g.waitForTimeout(450)
  await g.keyboard.up('a')
  const actor = (await state(h)).heroes[1]
  expect(actor.x).toBeGreaterThan(1095)
  expect(actor.x).toBeLessThan(1130)
  await shot(g, 'v1-gate-blocked-zh')
  await g.mouse.move(449, 400)
  for (let i = 0; i < 4 && (await gate()).hp > 0; i++) {
    await g.mouse.click(449, 400)
    await g.waitForTimeout(560)
  }
  expect((await gate()).hp).toBe(0)
  await g.keyboard.down('a')
  await expect.poll(async () => (await state(h)).heroes[1].x).toBeLessThan(1080)
  await g.keyboard.up('a')
  await shot(g, 'v1-breach-zh')
  await g.keyboard.down('d')
  await g.waitForTimeout(1700)
  await g.keyboard.up('d')
  await h.keyboard.down('d')
  await h.waitForFunction(() => window.observedBattle.heroes[0].x >= 1076)
  await h.keyboard.up('d')
  const focus = async () => (await state(h)).basin!.teams[0].focus
  await expect.poll(focus).toMatchObject({ action: 'mend', blocked: 'unsafe' })
  await shot(h, 'v1-mend-en')
  // A breach needs a quiet interval. An early tap must neither start
  // work under fire nor defer an order to the end of that interval.
  await h.keyboard.press('f')
  for (const key of ['Minus', 'Equal']) {
    for (let i = 0; i < 10; i++) await h.keyboard.press(key)
    await h.waitForTimeout(390)
    await shot(h, 'v1-mend-' + key)
  }
  // At maximum zoom the village and evacuation timer would run behind
  // the lesson panel. Check the actual painted rows and keep the gate
  // caption clear of the commander's arrow at the centre of the field.
  const captions = await h.evaluate(async () => {
    const lesson = document.querySelector('.development')!.getBoundingClientRect()
    const rows: string[] = []
    const overlaps: string[] = []
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, ...rest) {
      if (/^(Gate ·|Ashwick|Sheltering|Returning)/.test(value)) {
        const point = this.getTransform().transformPoint({x, y})
        const cx = point.x / devicePixelRatio
        const line = point.y / devicePixelRatio
        const half = this.measureText(value).width / 2
        rows.push(value)
        if (cx - half < lesson.right && line - 15 < lesson.bottom) overlaps.push(value)
        if (value.startsWith('Gate') && line > innerHeight / 2 - 78) overlaps.push(value)
      }
      original.call(this, value, x, y, ...rest)
    }
    try {
      await new Promise<void>(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())))
    } finally {
      CanvasRenderingContext2D.prototype.fillText = original
    }
    return {rows, overlaps}
  })
  expect(captions.rows.some(name => name.startsWith('Gate ·'))).toBe(true)
  expect(captions.overlaps).toEqual([])
  await expect.poll(async () => {
    const p = await focus()
    return p?.action === 'mend' && !p.blocked
  }, { timeout: 17000 }).toBe(true)
  expect((await gate()).hp).toBe(0)
  expect((await gate()).upgrade).toBeFalsy()
  await h.keyboard.press('f')
  await expect.poll(async () => (await gate()).hp, { timeout: 24000 }).toBe((await gate()).max)
  await shot(h, 'v1-gate-repaired-en')
  await Promise.all([h.close(), g.close()])
})

test('both human orders route siege columns into visible breaches', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await fixture(
    h,
    `
  b.creatures=[]
  for(const s of [0,1]){
    b.teams[s].era=2
    b.teams[s].points=165
    Object.assign(battle.heroes[s],{x:s?675:2645,y:970})
    b.land.add(s,-1,'gate',{x:s?2724:596,y:832},true)
    const flank=b.buildings.find(v=>v.span===1&&v.owner===s)
    b.land.hit(flank,9999,1-s)
    for(const u of b.units(1-s)){
       if(!u.hp)continue
       Object.assign(u,{x:flank.x+(s?-1:1)*(135+Math.floor(u.slot/9)*22),y:flank.y+(u.slot%9-4)*20,row:u.slot%9-4})
       if(u.slot%23===0)b.train(u,'ram')
    }
  }
 `,
  )
  await fight(h, g)
  for (const p of [h, g]) await p.keyboard.press('3')
  const initial = (await state(h)).camps[0]
  await h.waitForTimeout(3700)
  await shot(g, 'v1-flank-zh')
  await shot(h, 'v1-flank-en')
  await expect.poll(async () => (await state(h)).camps.every((v) => v < initial), { timeout: 21000 }).toBe(true)
  await Promise.all([h.close(), g.close()])
})
