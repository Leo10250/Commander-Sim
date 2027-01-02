import { test, expect } from '@playwright/test'
import { configureWorld } from '../src/game/atlas'
import { SETTLEMENTS, settlementRank } from '../src/game/kingdom'
import { SIDES } from '../src/game/model'
import { layout, portal, sideOf } from '../src/game/rampart'
import { pair, fight, shot, fixture, observe, state } from './players'

// Use the same generated terrain as the two seats. A gate at an arbitrary
// point is a standalone building, not the opening of a surveyed perimeter.
const seed = 351
test.beforeEach(() => configureWorld(seed))

test('both players preview and raise a full village enclosure and cross their gates', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  const villages = SIDES.map(s => layout(s, s)!)
  const gates = villages.map(v => v.edges[0])
  // Growth stops just short of the walls until a workshop comes online.
  // Stand within F range of the watchtower, in line with the future gate.
  await fixture(
    h,
    `
    b.creatures=[]
    const gates=${JSON.stringify(gates)}
    for(const s of [0,1]){
      const pos=b.sites[s], gate=gates[s]
      Object.assign(pos,{owner:s,prosperity:${SETTLEMENTS[2] - 1}})
      Object.assign(battle.heroes[s],{x:gate.x+gate.nx*96,y:gate.y+35})
      for(const u of b.units(s).slice(0,6)) Object.assign(u,{x:pos.x,y:pos.y+u.slot*18})
    }
    `,
    seed,
  )
  await fight(h, g)
  await Promise.all([h, g].map(async (p, s) => {
    await p.keyboard.press('b')
    const plan = p.locator('#office .work-site')
    await expect(plan).toBeVisible()
    await expect(plan).toContainText(s ? '→ 筑墙' : '→ Walls')
    await expect(plan).toContainText(s ? '建造后继续发展' : 'Build here to grow')
    await shot(p, s ? 'v1-gate-plan-zh' : 'v1-gate-plan-en')
    await p.keyboard.press('Escape')
    const action = p.locator('#hud [data-act=interact]')
    await expect(action).toBeVisible()
    await expect(action).toContainText(s ? '瞭望塔' : 'Watchtower')
    await expect(action).toBeEnabled()
  }))
  const segments = async () => (await state(h)).basin!.buildings.filter(q => q.span !== undefined)
  expect(await segments()).toHaveLength(0)
  await Promise.all([h, g].map(p => p.keyboard.press('f')))
  await expect.poll(async () => (await state(h)).basin!.buildings.filter(
    q => q.kind === 'tower' && q.site === q.owner && q.worker >= 0 && q.progress < 1,
  )).toHaveLength(2)
  expect(await segments()).toHaveLength(0)
  await shot(g, 'v1-gate-site-zh')
  await expect
    .poll(async () => (await segments()).filter(v => v.progress === 1 && v.hp === v.max).length, { timeout: 28000 })
    .toBe(22)
  const town = (await state(h)).basin!
  for (const s of SIDES) {
    expect(town.buildings.find(p => p.site === s && p.kind === 'tower')).toMatchObject({ owner: s, progress: 1 })
    expect(settlementRank(town.sites[s])).toBe(2)
    const ring = town.buildings.filter(p => p.owner === s && p.site === s && p.span !== undefined)
    expect(ring).toHaveLength(11)
    for (const { index, x, y, gate } of villages[s].edges)
      expect(ring.find(p => p.span === index)).toMatchObject({ x, y, kind: gate ? 'gate' : 'wall' })
  }
  await shot(h, 'v1-gate-ring-en')
  await shot(g, 'v1-gate-ring-zh')
  // Walk out through each gate and back inside under player control.
  for (const direction of [-1, 1]) {
    const keys = gates.map(gate => gate.nx * direction > 0 ? 'd' : 'a')
    await Promise.all([h, g].map((p, s) => p.keyboard.down(keys[s])))
    try {
      await expect.poll(async () => (await state(h)).heroes.every(
        (v, s) => sideOf(gates[s], v) * direction > 40,
      ), { intervals: [50] }).toBe(true)
    } finally {
      await Promise.all([h, g].map((p, s) => p.keyboard.up(keys[s])))
    }
  }
  await Promise.all([h.close(), g.close()])
})

test('hostile guest dash stops, a direct weapon opens a gap and the owner rebuilds', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  const door = layout(0, 0)!.edges[0]
  // Manual service keeps the automatic crew from taking the job the
  // instant the quiet interval expires, before the owner's second F.
  await fixture(
    h,
    `
    b.creatures=[]
    for(const s of [0,1]){
      battle.army.reserves[s]=0
      for(const u of b.units(s))u.hp=0
    }
    b.land.request(0,{site:-1,raised:0,slot:-1,serial:0,action:'repairOff'})
    const village=b.sites[0]
    village.owner=0
    const gate=b.land.add(0,0,'gate',${JSON.stringify(door)},true)
    gate.hp=68
    Object.assign(b.units(0)[0],{hp:42,x:village.x,y:village.y})
    Object.assign(h,${JSON.stringify(portal(door, 1, 147))})
    Object.assign(g,${JSON.stringify(portal(door, -1, 100))})
    `,
    seed,
  )
  await fight(h, g)
  const gate = async () => (await state(h)).basin!.buildings.find(q => q.site === 0 && q.span === 0)!
  const auto = g.locator('#hud [data-act=auto]')
  await auto.click()
  await expect(auto).toHaveAttribute('aria-pressed', 'false')
  expect((await state(h)).basin!.teams[0].maintenance.auto).toBe(false)
  expect((await gate()).hp).toBe(68)
  const enter = door.nx < 0 ? 'a' : 'd'
  const leave = door.nx < 0 ? 'd' : 'a'
  await g.keyboard.down(enter)
  await g.keyboard.press('Space')
  await expect.poll(async () => (await state(h)).heroes[1].dash, { intervals: [40] }).toBeGreaterThan(0)
  await h.waitForFunction(() => window.observedBattle.heroes[1].act !== 'dash')
  await g.keyboard.up(enter)
  const actor = (await state(h)).heroes[1]
  expect(sideOf(door, actor)).toBeLessThan(0)
  expect(sideOf(door, actor)).toBeGreaterThan(-35)
  expect((await gate()).hp).toBe(68)
  await shot(g, 'v1-gate-blocked-zh')
  const { width, height } = g.viewportSize()!
  const aim = width / 2 + door.nx * 180
  await g.mouse.move(aim, height / 2)
  for (let i = 0; i < 4 && (await gate()).hp > 0; i++) {
    const before = (await gate()).hp
    await g.mouse.click(aim, height / 2)
    await expect.poll(async () => (await gate()).hp, { intervals: [50] }).toBeLessThan(before)
    await h.waitForFunction(() => window.observedBattle.heroes[1].act === 'idle')
  }
  expect((await gate()).hp).toBe(0)
  await g.keyboard.down(enter)
  await expect.poll(async () => sideOf(door, (await state(h)).heroes[1]), { intervals: [40] }).toBeGreaterThan(15)
  await g.keyboard.up(enter)
  await shot(g, 'v1-breach-zh')
  await g.keyboard.down(leave)
  await expect.poll(async () => sideOf(door, (await state(h)).heroes[1]), { intervals: [50] }).toBeLessThan(-320)
  await g.keyboard.up(leave)
  await h.keyboard.down(leave)
  await h.waitForFunction(({ x, nx }) => (window.observedBattle.heroes[0].x - x) * nx <= 19, door)
  await h.keyboard.up(leave)
  const focus = async () => (await state(h)).basin!.teams[0].focus
  await expect.poll(focus).toMatchObject({ action: 'mend', blocked: 'unsafe' })
  await shot(h, 'v1-mend-en')
  // A breach needs a quiet interval. An early tap must neither start
  // work under fire nor defer an order to the end of that interval.
  const action = h.locator('#hud [data-act=interact]')
  await expect(action).toBeDisabled()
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
  expect((await gate()).worker).toBe(-1)
  await expect(action).toBeEnabled()
  await h.keyboard.press('f')
  await expect.poll(async () => (await gate()).worker).toBeGreaterThanOrEqual(0)
  await expect.poll(async () => (await gate()).hp, { timeout: 24000 }).toBe((await gate()).max)
  await shot(h, 'v1-gate-repaired-en')
  await Promise.all([h.close(), g.close()])
})

test('both human orders route siege columns into visible breaches', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  const camps = SIDES.map(s => layout(-1, s)!)
  // Each commander has the enemy camp in sight from outside its breach.
  // The entire attacking column starts on the same side as its commander.
  await fixture(
    h,
    `
    b.creatures=[]
    const gates=${JSON.stringify(camps.map(c => c.edges[0]))}
    for(const s of [0,1]){
      b.teams[s].era=2
      b.teams[s].points=165
      const gate=gates[s]
      b.land.add(s,-1,'gate',gate,true)
      const flank=b.buildings.find(v=>v.span===1&&v.owner===s)
      b.land.hit(flank,9999,1-s)
      Object.assign(battle.heroes[1-s],{x:flank.x-gate.nx*42,y:flank.y})
      for(const u of b.units(1-s)){
         if(!u.hp)continue
         const row=u.slot%9-4
         Object.assign(u,{x:flank.x-gate.nx*(135+Math.floor(u.slot/9)*22),y:flank.y+row*20,row})
         if(u.slot%23===0)b.train(u,'ram')
      }
    }
    `,
    seed,
  )
  await fight(h, g)
  const initial = await state(h)
  expect(initial.heroes.map(v => v.order)).toEqual(['follow', 'follow'])
  expect(initial.exposed).toEqual([false, false])
  for (const s of SIDES) {
    const flank = initial.basin!.buildings.find(v => v.owner === s && v.span === 1)
    expect(flank).toMatchObject({ site: -1, kind: 'wall', hp: 0 })
    expect(sideOf(camps[s].edges[1], initial.heroes[1-s])).toBeLessThan(0)
  }
  await Promise.all([h, g].map(p => p.keyboard.press('3')))
  await expect.poll(async () => (await state(h)).heroes.map(v => v.order)).toEqual(['charge', 'charge'])
  await expect.poll(async () => (await state(h)).tick).toBeGreaterThan(initial.tick + 210)
  await shot(g, 'v1-flank-zh')
  await shot(h, 'v1-flank-en')
  // Ground troops have to reach the camp through the open flank while
  // the rest of the perimeter still stands. A second breach cannot count.
  const entered = [false, false]
  await expect.poll(async () => {
    const frame = await state(h)
    for (const s of SIDES) {
      const ring = frame.basin!.buildings.filter(p => p.owner === s && p.site === -1 && p.span !== undefined)
      if (frame.exposed[s] && ring.every(p => p.span === 1 || p.hp > 0)) entered[s] = true
    }
    return frame.camps.every((v, s) => v < initial.camps[s])
  }, { timeout: 21000, intervals: [150] }).toBe(true)
  expect(entered).toEqual([true, true])
  await Promise.all([h.close(), g.close()])
})
