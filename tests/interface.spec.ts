import { test, expect, type Page } from '@playwright/test'
import { act, observe, pair, shot, fight, fixture, state, signalFixture } from './players'
import { type Battle } from '../src/game/battle'
import { configureWorld } from '../src/game/atlas'
import { ECONOMY, MILESTONES } from '../src/game/content'
import { economicPoint } from '../src/game/map'
import { CAMPS } from '../src/game/model'
import { CAMP_BOW_RANGE } from '../src/game/perimeter'

const oppositeBanks = 66
const windows = [
  [1152, 720],
  [1280, 800],
  [1440, 900],
  [1512, 982],
  [1920, 1080],
]
const primary = [
  '.era-panel',
  '#build-launch',
  '#office',
  '.world-time',
  '.scoreboard',
  '.global',
  '#advance',
  '#warning',
  '#news',
  '#fall-notice > div > div',
  '#fall-notice:not([hidden]) ~ #reward-ticker > div',
  '.fighter',
  '.orders',
  '.mini',
  '#tactical',
  '#lineage',
  '.context',
  '.lesson',
  '#groups',
  '#survey',
  '#threatened',
  '#opponent',
  '#find-card',
  '#supply-info',
  '#skill-info',
]
async function layout(p: Page, id: string) {
  await shot(p, 'ui-' + id)
  const issues = await p.evaluate(
    ({ primary, id }) => {
      const issues: string[] = []
      const boxes = primary
        .map((name) => ({ name, e: document.querySelector<HTMLElement>(name) }))
        .filter(({ e }) => e && e.getBoundingClientRect().height && getComputedStyle(e).visibility !== 'hidden')
        .map(({ name, e }) => ({ name, r: e!.getBoundingClientRect(), el: e! }))
      let closest = innerWidth,
        used = 0
      const overlaps = (a: DOMRect, b: DOMRect) =>
        Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
        Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
      const cx = innerWidth / 2,
        cy = innerHeight / 2
      for (const [i, { name, r, el }] of boxes.entries()) {
        if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
          issues.push(name + ' out of view')
        if (el.scrollWidth > el.clientWidth + 3)
          issues.push(name + ' width +' + (el.scrollWidth - el.clientWidth))
        if (name === '#office') {
          for (const item of el.querySelectorAll<HTMLElement>('.work-bottom button, footer, .work-feedback')) {
            const rect = item.getBoundingClientRect()
            if (rect.height && (rect.top < r.top || rect.bottom > r.bottom || rect.left < r.left || rect.right > r.right))
              issues.push(name + ' clips ' + (item.dataset.office ?? item.tagName))
          }
        }
        // This decision intentionally sits over the battlefield. Continue
        // checking the live controls behind it against one another.
        if (name === '#lineage') {
          if (Math.abs(r.left + r.width / 2 - cx) > 1 || Math.abs(r.top + r.height / 2 - cy) > 1)
            issues.push(name + ' off center')
          continue
        }
        for (const b of boxes.slice(i + 1))
          if (b.name !== '#lineage' && !el.contains(b.el) && !b.el.contains(el) && overlaps(r, b.r))
            issues.push(name + ' covers ' + b.name)
        const distance = Math.hypot(
          Math.max(0, r.left - cx, cx - r.right),
          Math.max(0, r.top - cy, cy - r.bottom),
        )
        closest = Math.min(closest, distance)
        if (distance < Math.min(80, innerHeight * 0.1)) issues.push(name + ' crowds the fighter')
        used += r.width * r.height
      }
      return {
        id,
        width: innerWidth,
        height: innerHeight,
        issues,
        clear: Math.floor(closest),
        area: Math.round((100 * used) / (innerWidth * innerHeight)),
      }
    },
    { primary, id },
  )
  console.log('HUD', JSON.stringify(issues))
  expect.soft(issues.issues, id).toEqual([])
}
const office = (p: Page, key: string) => p.locator('[data-office="' + key + '"]:visible').first()
const frames = (h: Page, g: Page, label: string) =>
  Promise.all([layout(h, label + '-zh'), layout(g, label + '-en')])
async function zoom(p: Page, direction: number, steps = 11) {
  for (let j = 0; j < steps; j++) await p.keyboard.press(direction === 1 ? '=' : '-')
}
async function swap(h: Page, g: Page) {
  await act(h, 'language').click()
  await act(g, 'language').click()
  await expect(h.locator('html')).toHaveAttribute('lang', 'zh-CN')
}
test('simultaneous world and personal progression inside a horde, across both zoom limits and five viewports', async ({
  browser,
}) => {
  test.setTimeout(55000)
  const { h, g } = await pair(browser, 250)
  await observe(h)
  await swap(h, g)
  await fixture(
    h,
    `
   battle.tick=237*60
   b.creatures=[]
   for (const [s,t] of b.teams.entries()){
     t.era=1;t.points=${MILESTONES[2]-1}
     b.sites[s].owner=s
     b.land.add(s,s,'barracks',{x:b.sites[s].x,y:b.sites[s].y+112},true)
     const enemy=s===0?1:0
     const yard=b.buildings.find(p=>p.owner===s&&p.kind==='yard')
     b.land.hit(yard,300,enemy)
   }
   b.wild.schedule('blood',1)
 `,
  )
  await fight(h, g, /^16:/)
  await Promise.all([zoom(h, -1), zoom(g, 1)])
  await expect.poll(async () => (await state(h)).basin!.event?.active).toBe(true)
  await expect.poll(async () => (await state(h)).basin!.teams[0].era).toBe(2)
  await frames(h, g, 'pulse')
  await Promise.all([zoom(h, 1), zoom(g, -1)])
  for (const [width, height] of windows) {
    await Promise.all([h.setViewportSize({ width, height }), g.setViewportSize({ width, height })])
    await h.waitForTimeout(260)
    await frames(h, g, 'pressure-' + width)
  }
  for (const p of [h, g]) {
    if (!(await p.locator('#lineage').isVisible())) await p.keyboard.press('c')
    await expect(p.locator('#lineage')).toBeVisible()
    await p.locator('[data-lineage="arcane"]').click()
    await expect(p.locator('#lineage-confirm')).toBeEnabled()
  }
  await frames(h, g, 'lineage')
  for (const p of [h, g]) await p.keyboard.press('c')
  await Promise.all([h.close(), g.close()])
})

function calamity(game: Battle, underAttack: boolean) {
  const b = game.basin!
  game.tick = 37000
  b.creatures = []
  b.wild.schedule('invasion', 10)
  for (const s of [0, 1] as const) {
    const t = b.teams[s],
      v = b.sites[s],
      h = game.heroes[s],
      u = b.units(s)
    v.owner = s
    Object.assign(t, {
      era: 3,
      points: 241,
      primary: 'industry',
      path: 'modern',
      phase: 3,
      secondary: 'savage',
      native: true,
      rally: s,
    })
    // Keep the home alarm open during the initial compact skill inspection.
    if (underAttack) t.alarmUntil = game.tick + 480
    Object.assign(h, { x: v.x, y: v.y, hp: 0 })
    game.army.command(h, 'hold', game.tick)
    const training = b.land.add(s, s, 'training', { x: v.x, y: v.y - 145 }, true)
    const barracks = b.land.add(s, s, 'barracks', { x: v.x + (v.x < b.sites[2].x ? -94 : 94), y: v.y + 112 }, true)
    for (const [i, a] of u.entries()) {
      if (a.hp)
        Object.assign(a, { x: v.x + 16 * ((i % 10) - 5), y: v.y + 19 * (Math.floor(i / 10) - 5), wait: 1 })
    }
    const major = u[0]
    b.train(major, 'tank')
    major.hp = 22
    major.struckAt = game.tick - 3
    b.cohesion.critical(major)
    game.army.reserves[s] = 0
    // Only one captain can still take their tank to a safe training camp.
    b.land.hit(s ? training : barracks, 160, s ? 0 : 1)
  }
}

const shortView = { width: 768, height: 480 }
for (const view of [
  { label: 'risk', suffix: '' },
  { label: 'risk-compact', suffix: ' on compact screens', zh: shortView, en: { width: 1024, height: 640 } },
  { label: 'risk-alternate', suffix: ' with English at 768px and Chinese at 800px', zh: { width: 800, height: 600 }, en: shortView },
]) {
  const title = 'takeover, wounded major, recovery map and enemy production warning stay visible while building'
  test(title + view.suffix, async ({ browser }) => {
    const { h, g } = await pair(browser, 100)
    await observe(h)
    await swap(h, g)
    const { label, zh, en } = view
    const compact = !!(zh && en)
    if (compact) {
      await h.setViewportSize(zh)
      await g.setViewportSize(en)
    }
    const both = (job: (p: Page, s: number) => Promise<void>) => Promise.all([h, g].map(job))
    await fixture(h, `(${calamity.toString()})(battle, ${compact})`)
    await fight(h, g)
    await expect.poll(async () => (await state(h)).heroes.every((q) => q.back > 0)).toBe(true)
    await expect.poll(async () => (await state(h)).basin!.teams.every((q) => q.signals.critical > 0)).toBe(true)
    if (compact) {
      await both(async (p) => {
        await p.keyboard.press('i')
        await expect(p.locator('#skill-info[data-pinned]')).toBeVisible()
        await expect(p.locator('.rally-alarm')).toBeVisible()
      })
      await frames(h, g, label + '-alarm')
      await both(async (p) => {
        await expect(p.locator('.rally-alarm [data-guard="fortify"]')).toBeInViewport({ ratio: 1 })
        await p.keyboard.press('Escape')
      })
    }
    await frames(h, g, label)
    await both(async (p, s) => {
      await p.keyboard.press('b')
      await office(p, 'tab/build').click()
      await expect(p.locator('#threatened')).toBeVisible()
      await expect(p.locator('#threatened')).toContainText(s ? 'Training Camp' : '兵营')
      await expect(p.locator('#news.urgent')).toContainText(s ? 'Critical' : '濒危')
      await expect(p.locator('#fall-notice [role=timer]:visible, #body-return:visible')).toBeVisible()
      await expect(p.locator('.mini canvas')).toBeVisible()
      await expect(p.locator('.guard-count')).toBeVisible()
    })
    await frames(h, g, label + '-build')
    await both(async (p, s) => {
      await p.locator('#threatened').click()
      await expect(p.locator('#office[data-section=service] .work-details')).toContainText(s ? 'Training Camp' : '兵营')
    })
    await frames(h, g, label + '-service')
    await both(async (p) => {
      const insight = p.locator('#office .work-insight')
      const remaining = () => insight.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)
      for (let rest = await remaining(); rest > 1; rest = await remaining()) {
        await p.keyboard.press('PageDown')
        expect(await remaining()).toBeLessThan(rest)
      }
      await p.keyboard.press('Escape')
      await p.keyboard.press('z')
      await expect(p.locator('#supply-info')).toBeVisible()
    })
    await frames(h, g, label + '-supply')
    await both(async (p, s) => {
      const supply = p.locator('#supply-info')
      await expect(supply).toContainText(s ? 'Active training camps' : '有效训练营')
      await supply.press('End')
      await expect(supply.locator('p:last-child')).toBeInViewport({ ratio: 0.98 })
      await p.keyboard.press('Escape')
      await p.keyboard.press('i')
      await expect(p.locator('#skill-info')).toBeVisible()
    })
    await frames(h, g, label + '-skill')
    await Promise.all([h.close(), g.close()])
  })
}

test('both seats inspect and confirm replacement and removal remotely at capacity', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await swap(h, g)
  await fixture(
    h,
    `
   b.creatures=[]
   for(const s of [0,1]){
     const site=b.sites[s]
     site.owner=s
     const a={x:site.x+(s?94:-94),y:site.y+112}
     b.land.add(s,s,'barracks',a,true)
     for(const [j,u] of b.units(s).entries()) if(u.hp)Object.assign(u,{x:a.x+j%6,y:a.y+j%8})
   }`,
  )
  await fight(h, g)
  const both = async (job: (p: Page, s: number) => Promise<void>) => Promise.all([job(h, 0), job(g, 1)])
  await both(async (p, s) => {
    await p.keyboard.press('b')
    await office(p, 'site/' + s).click()
    await office(p, 'pick/training').click()
    await expect(office(p, 'submit')).toBeDisabled()
  })
  await frames(h, g, 'full')
  await both(async (p, s) => {
    await office(p, 'pick/barracks').click()
    await office(p, 'submit').click()
    await office(p, 'pick/' + (s ? 'removePlot' : 'training')).click()
    await office(p, 'submit').click()
    await expect(office(p, 'submit')).toContainText(s ? 'Confirm' : '确认')
  })
  await frames(h, g, 'replace')
  const read = async () =>
    (await state(h)).basin!.buildings.filter((p) => p.site >= 0 && !p.vacant).map((p) => p.kind)
  expect(await read()).toEqual(['barracks', 'barracks'])
  await both(async (p) => {
    await office(p, 'submit').click()
  })
  await expect.poll(read).toEqual(['training'])
  await frames(h, g, 'replaced')
  await Promise.all([h.close(), g.close()])
})

test('three gates have distinct compass bearings and maintenance never scrolls its controls offscreen', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await swap(h, g)
  // Opposite riverbanks give each home a different inward-facing gate.
  configureWorld(oppositeBanks)
  const plots = ([0, 1] as const).map((s) =>
    (['barracks', 'training'] as const).map((kind) => ({
      kind,
      point: economicPoint(CAMPS[s], ECONOMY.indexOf(kind), true, s),
    })),
  )
  await fixture(
    h,
    `
   b.creatures=[]
   for(const s of [0,1]) {
     for (const {kind,point} of ${JSON.stringify(plots)}[s]) b.land.add(s,-1,kind,point,true)
     b.teams[s].maintenance.improve=false
     b.teams[s].points=130
     b.teams[s].era=1
   }
   // Let both kingdoms raise the actual perimeter before damaging it.
   b.arms.step()
   for(const wall of b.buildings) if(wall.kind==='wall') b.land.hit(wall,80,1-wall.owner)
 `,
    oppositeBanks,
  )
  await fight(h, g)
  const both = async (job: (p: Page, s: number) => Promise<void>) => Promise.all([job(h, 0), job(g, 1)])
  await both(async (p) => {
    await office(p, 'upgrade').click()
  })
  await frames(h, g, 'compass')
  await both(async (p, s) => {
    const names = await p.locator('.work-rows button span').allTextContents()
    for (const k of s ? ['West gate', 'North gate', 'South gate'] : ['东门', '北门', '南门'])
      expect(names).toContain(k)
    await p.keyboard.press('Enter')
    await expect(p.locator('.work-links')).toContainText(s ? 'Fort' : '要塞')
    await p
      .locator('.work-rows button')
      .filter({ hasText: s ? 'South gate' : '南门' })
      .click()
    await expect(p.locator('.work-details')).toContainText(s ? 'South gate' : '南门')
  })
  await frames(h, g, 'work-progress')
  await both(async (p) => {
    for (let i = 0; i < 9; i++) {
      await p.keyboard.press('ArrowDown')
      const bad = await p.locator('#office').evaluate((el) => {
        const bounds = el.getBoundingClientRect()
        const card = el.querySelector('.work-rows [aria-pressed=true]')!.getBoundingClientRect()
        const list = el.querySelector('.work-rows')!.getBoundingClientRect()
        const footer = el.querySelector('footer')!.getBoundingClientRect()
        return [
          el.scrollHeight - el.clientHeight > 1,
          card.top < list.top - 2,
          card.bottom > list.bottom + 2,
          footer.bottom > bounds.bottom,
        ]
      })
      expect.soft(bad).toEqual([false, false, false, false])
    }
  })
  await Promise.all([h.close(), g.close()])
})
test('automatic deployment explains a blocked pickup with an actionable alternative', async ({ browser }) => {
  const { h, g } = await pair(browser, 40)
  await observe(h)
  await fixture(
    h,
    `
   b.creatures=[]
   for(const s of [0,1]){
     const hero=battle.heroes[s]
     const team=b.teams[s]
     team.points=230; team.era=3; team.primary='arcane';team.path='mythic';team.phase=3;team.secondary='savage';team.native=true
     b.train(b.units(s)[0],'dragon')
     b.land.drop('egg',hero,{kind:'taming',eligible:1<<s,until:battle.tick+3000})
   }
 `,
  )
  await fight(h, g)
  for (const [p, lang] of [
    [h, 'en'],
    [g, 'zh'],
  ] as const) {
    const quick = act(p, 'interact')
    await expect(quick).toBeVisible()
    await expect(quick).toBeDisabled()
    await expect(quick).toContainText(p === h ? 'Major slot taken' : '主力名额已用')
    await expect(quick).toContainText(p === h ? 'Dragon' : '巨龙')
    await expect(quick.locator('kbd')).not.toHaveText('F')
    await expect(quick).toContainText('V')
    await p.keyboard.press('f')
    await layout(p, 'egg-' + lang)
    await p.keyboard.press('v')
    await expect(p.locator('#find-card')).toBeVisible()
    await layout(p, 'study-' + lang)
  }
  expect((await state(h)).basin!.loot.every((l) => l.owner === -1)).toBe(true)
  await Promise.all([h.close(), g.close()])
})

test('early home alert lets either seat send a guard without turning or recalling the main force', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await swap(h, g)
  configureWorld(oppositeBanks)
  await fixture(
    h,
    `
  b.creatures=[]
  const camps=${JSON.stringify(CAMPS)}
  for(const s of [0,1]){
    const p=battle.heroes[s]
    p.y=b.sites[s].y
    p.x=b.sites[s].x
    battle.army.command(p,'charge',battle.tick)
    // The yard can see a line of approaching troops beyond the bastion's volley.
    const home=camps[1-s]
    const yard=b.buildings.find(q=>q.owner===1-s&&q.kind==='yard')
    const bearing=Math.atan2(yard.y-home.y,yard.x-home.x)
    const invaders=b.units(s).filter(u=>u.hp&&!u.guard).slice(0,12)
    for(const u of b.units(s))if(u.hp)Object.assign(u,{x:p.x+u.slot%12*9,y:p.y+u.slot%7*15})
    invaders.forEach((u,i)=>{
      const angle=bearing+(i-5.5)*.05, distance=${CAMP_BOW_RANGE + 30}
      Object.assign(u,{x:home.x+distance*Math.cos(angle),y:home.y+distance*Math.sin(angle),stun:18})
    })
  }
 `,
    oppositeBanks,
  )
  await fight(h, g)
  await Promise.all(
    [h, g].map(async (p, s) => {
      const alert = p.locator('#warning')
      await expect(alert).toContainText(s ? 'Enemy approaching' : '敌军逼近')
      await alert.click()
      await expect(p.locator('#office .selected-aux')).toHaveAttribute('data-office', 'squad')
    }),
  )
  await frames(h, g, 'relief')
  await Promise.all([h, g].map(async (p) => p.keyboard.press('Enter')))
  await expect
    .poll(async () => (await state(h)).basin!.teams.map((t) => t.squads[0]?.mission))
    .toEqual(['guard', 'guard'])
  for (const p of [h, g]) {
    await p.keyboard.press('Escape')
    await expect(p.locator('#warning')).toContainText(/Guards|Returning|守军|回防/)
    await p.locator('#warning').click()
    await expect(p.locator('#office .selected-aux')).toHaveCount(0)
    await p.keyboard.press('Enter')
    await p.keyboard.press('Enter')
    await p.keyboard.press('Escape')
  }
  const f = await state(h)
  for (const s of [0, 1]) {
    expect(f.heroes[s].order).toBe('charge')
    expect(f.basin!.teams[s].squads[0]?.mission).toBe('guard')
    expect(f.camps[s]).toBe(3000)
    expect(f.basin!.buildings.some((p) => p.kind === 'barracks')).toBe(false)
  }
  await frames(h, g, 'returning')
  await Promise.all([h.close(), g.close()])
})
test('readiness follows horn cooldown and possession, and a blocked rally names the fallback', async ({
  browser,
}) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await swap(h, g)
  await fixture(
    h,
    `
  b.creatures=[]
  g.hp=0
  battle.advance()
  self.addEventListener('charge-horns', () => {
    blue.horn=red.horn=100
    h.horn=g.horn=2
    red.rally=1
    b.sites[1].owner=1
    const enemy=b.units(0)[9]
    Object.assign(enemy,{x:b.sites[1].x+120,y:b.sites[1].y,stun:12})
    b.units(1)[9].hp=0
    b.lost(b.units(1)[9])
  }, {once:true})
 `,
  )
  await fight(h, g)
  // Start the short cooldown and blocked rally only once both HUDs are live.
  await signalFixture(h, 'charge-horns')
  await expect(h.locator('[data-skill=horn]')).toHaveAttribute('data-state', 'cooling')
  await expect(h.locator('#news')).not.toContainText('号角就绪')
  await expect(h.locator('#news')).toContainText('号角就绪', { timeout: 4200 })
  await expect(h.locator('[data-skill=horn]')).toHaveAttribute('data-state', 'ready')
  await expect(g.locator('#news')).not.toContainText('Horn ready')
  await expect(g.locator('[data-skill=horn]')).toBeDisabled()
  await h.keyboard.press('r')
  await expect(h.locator('[data-skill=horn]')).toHaveAttribute('data-state', 'cooling')
  await expect(h.locator('#news')).not.toContainText('号角就绪')
  await g.keyboard.press('z')
  await expect(g.locator('#supply-info')).toContainText('Fallback')
  await expect(g.locator('#supply-info')).toContainText('Rally here')
  await layout(g, 'fallback-en')
  await Promise.all([h.close(), g.close()])
})

test('damaged buildings offer both repair and safe replacement at a distance', async ({ browser }) => {
  const { h, g } = await pair(browser, 100)
  await observe(h)
  await swap(h, g)
  await fixture(
    h,
    `
 b.creatures=[]
 for(const s of [0,1]){
    b.sites[s].owner=s
    const point=b.sites[s]
    b.teams[s].maintenance.auto=false
    const p=b.land.add(s,s,'barracks',{x:point.x+115,y:point.y-104},true)
    b.land.hit(p,240,s?0:1)
    b.teams[s].rally=s
 }
 `,
  )
  await fight(h, g)
  await Promise.all(
    [h, g].map(async (p, s) => {
      await p.keyboard.press('b')
      await office(p, 'site/' + s).click()
      await office(p, 'pick/barracks').click()
      await expect(office(p, 'submit')).toContainText(s ? 'View repairs' : '查看修复')
      await office(p, 'submit').click()
      await expect(office(p, 'submit')).toContainText(s ? 'Repair' : '修复')
      await expect(office(p, 'replace')).toBeEnabled()
    }),
  )
  await frames(h, g, 'remodel')
  await Promise.all(
    [h, g].map(async (p, s) => {
      await office(p, 'replace').click()
      await office(p, 'pick/training').click()
      await p.keyboard.press('Enter')
      await expect(office(p, 'submit')).toContainText(s ? 'Confirm' : '确认')
      await p.keyboard.press('Escape')
      await p.keyboard.press('Escape')
      await p.keyboard.press('Escape')
    }),
  )
  expect((await state(h)).basin!.buildings.filter((p) => p.kind === 'barracks' && p.hp)).toHaveLength(2)
  await Promise.all([h.close(), g.close()])
})
