import type { Frame, Vec } from '../game/model'
import type { Project } from '../game/opening'
import type { Farm } from '../game/estateRules'
import { visibility } from '../game/vision'
import { crewPosition } from '../game/supplyCrews'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { buildingSprite, garden, height, homeland } from './estateArt'
import { playerColor, townSeat } from './playerColors'
import { buildingTrim } from './townFlags'
export { projectArt } from './estateArt'
import { person, shaft } from './frontierPeople'
import { goodColor } from './wealthNames'

const ink = '#1a1630', gold = '#ffbf4b', cream = '#fff2bb', timber = '#864238'
const pal = { k: ink, g: gold, w: cream, r: '#ee433a' }

export function firstTown(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean, visualTick=f.tick) {
  const o = f.basin!.journey!.opening!, towns = f.basin!.frontier!.towns
  // The same porter as the build crew walks the actual supply route. Never
  // draw a hidden destination through the fog or advance work while paused.
  for (const c of o.estate?.crews??[]) {
    if(c.full)continue
    const pos=crewPosition(c,visualTick)
    if(visibility(f,0,pos)!==2)continue
    const p=screen(pos)
    if(p.x<-40*z||p.x>innerWidth+40*z||p.y<-40*z||p.y>innerHeight+60*z)continue
    const facing=(c.to.x>=c.from.x?1:-1)*(c.loaded?-1:1)
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y))
    g.scale(z*facing,z)
    g.imageSmoothingEnabled=false
    const frame=reduced||c.paused!==undefined?0:Math.floor(visualTick/5)
    person(g,'porter',c.loaded?'loaded':'walk',frame)
    if(c.loaded){
      rect(g,ink,-7,-43,14,10)
      rect(g,goodColor(c.good),-5,-41,10,6)
      rect(g,cream,-4,-41,3,2)
    }
    g.restore()
  }
  if (!o.works.length && !o.estate?.farms.length) return
  // Stay with the band if the player intercepts it far from the town.
  if (o.raid && visibility(f, 0, o.raid) === 2) {
    const at = screen(o.raid)
    g.save()
    g.translate(at.x, at.y-86*z)
    g.scale(2*z, 2*z)
    stamp(g, ['kkk.....kkk','krwkk.kkwrk','kkrrwwwrrkk','..kkrrrkk..','....kkk....'], -5, 0, pal)
    g.restore()
    if (o.raid.progress > 0) {
      const center = screen(towns[o.town])
      g.save()
      g.translate(center.x, center.y-139*z)
      g.scale(2*z, 2*z)
      rect(g, ink, -24, -1, 48, 6)
      rect(g, pal.r, -23, 0, 46*o.raid.progress, 4)
      g.restore()
    }
  }
  for (const p of o.works) construction(g, f, screen, z, reduced, p)
  for (const p of o.estate?.farms??[]) construction(g, f, screen, z, reduced, p)
}

// Take the spent load from the square to the builders. The porter turns
// with the chosen plot, and the wheel follows distance, not frame rate.
function handcart(g: Brush, p: Project, at: Vec, from: Vec, hero: Vec, z: number, age: number) {
  const side = at.x >= from.x ? 1 : -1
  const dx = at.x - from.x - side*54*z, dy = at.y - from.y + 14*z
  const length = Math.hypot(dx, dy)/z
  const distance = age*2
  if (distance >= length) return
  const x = from.x + dx*distance/length, y = from.y + dy*distance/length
  g.save()
  g.translate(Math.round(x), Math.round(y))
  g.scale(side*z, z)
  if (Math.abs(hero.x-x) < 54*z && Math.abs(hero.y-y) < 35*z) g.globalAlpha *= .4
  person(g, 'porter', 'walk', Math.floor(distance/5), 'push')
  g.translate(23, -2)
  shaft(g, -17, -5, 29, 0, timber)
  rect(g, ink, -10,-10,21,7)
  rect(g, '#b56642', -9,-9,19,5)
  rect(g, '#ffcb72', -9,-9,19,1)
  const c = p.cost ? goodColor(p.cost) : '#e3a168'
  if (p.cost === 'fruit') {
    for (const [a,b] of [[-6,-12],[0,-13],[6,-12]]) {
      oval(g, ink, a,b,4,4)
      oval(g, c, a,b,3,3)
      rect(g, '#b8ec5f', a,b-4,3,2)
    }
  } else {
    const w = p.cost === 'steel' ? 7 : 11
    for (const j of [0,1]) {
      rect(g, ink, j-w-1,-14-j*4,w*2+2,5)
      rect(g, c, j-w,-13-j*4,w*2,3)
      rect(g, cream, j-w,-13-j*4,w,1)
    }
  }
  oval(g, ink, 5,-2,5,5)
  const ux = Math.round(Math.cos(distance/5)*3), uy = Math.round(Math.sin(distance/5)*3)
  shaft(g, 5-ux,-2-uy,2*ux,2*uy, gold)
  shaft(g, 5-uy,-2+ux,2*uy,-2*ux, gold)
  g.restore()
}

// A single reusable wood-and-rope bay. Add a pair of bays as each
// storey goes up, keeping the middle clear for the actual building.
let bay: HTMLCanvasElement | undefined
function scaffold(g: Brush, span: number, rise: number, progress: number) {
  if (!bay) {
    const tile = canvas(15, 15)
    shaft(tile, 3, 13, 8, -10, '#d08146')
    for (const x of [2, 11]) {
      rect(tile, ink, x-1, 1, 4, 14)
      rect(tile, timber, x, 2, 2, 12)
      rect(tile, '#d08146', x, 2, 1, 11)
    }
    rect(tile, ink, 0, 0, 15, 4)
    rect(tile, timber, 1, 1, 13, 2)
    rect(tile, '#e99d58', 1, 1, 13, 1)
    for (const x of [2, 11]) rect(tile, cream, x, 1, 2, 2)
    bay = tile.canvas
  }
  const levels = Math.floor((rise-9)/12)
  const floors = Math.min(levels, 1+Math.floor(progress*levels))
  for (let i = 1; i <= floors; i++) {
    const y = 1-i*12
    g.drawImage(bay, -span-7, y)
    g.drawImage(bay, span-7, y)
  }
  return 1-floors*12
}

// Upgrading replaces the job with a report. Only celebrate the matching
// completion, never a queued order, an old save or another town's work.
const finishTicks = 42
function completionAge(f: Frame, p: Project | Farm) {
  if (!p.level) return f.tick-p.done
  const reports = f.basin!.journey!.reports
  if (reports) for (let i = reports.length-1; i >= 0; i--) {
    const e = reports[i], age = f.tick-e.at
    if (age >= finishTicks) break
    if (age < 0) continue
    if (e.kind === 'upgrade' && e.ready && e.target === p.level && e.town === p.town) return age
  }
  return finishTicks
}

function construction(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean, p: Project | Farm) {
  const pos = screen(p), t = f.basin!.frontier!.towns[p.town]
  if (pos.x < -120*z || pos.x > innerWidth+120*z || pos.y < -100*z ||
      pos.y > innerHeight+180*z || visibility(f, 0, p) !== 2) return
  const tower = p.kind === 'tower', top = -height(p.kind,p.level), step = reduced ? 0 : Math.floor(f.tick/6) % 8
  const building = (p.paused ?? f.tick) < p.done
  const owned = t.owner === 0 && p.paused === undefined
  const j = f.basin!.journey!, seat = townSeat(t,j)
  const trim = buildingTrim(t.owner,seat,!!j.company && !j.realms)
  const job = p.job ?? (building ? p : undefined)
  // In the star chapter the starter tower is part of the eastern ward.
  // Keep construction and subsequent upgrades on their normal job layer.
  if (f.basin?.starAge && p.town === 0 && tower && !p.level && !job) return
  const h = screen(f.heroes[0]), culture = homeland(f)
  g.save()
  g.translate(Math.round(pos.x), Math.round(pos.y))
  g.scale(2*z, 2*z)
  g.imageSmoothingEnabled = false
  if (Math.abs(h.x-pos.x) < 65*z && h.y > pos.y-110*z && h.y < pos.y+39*z) g.globalAlpha *= .34
  g.save()
  if (!owned) g.globalAlpha *= .5
  if (job) {
    const active = owned && job.paused === undefined
    const progress = Math.max(0, Math.min(1, ((job.paused ?? f.tick)-job.start)/(job.done-job.start)))
    const target = p.job?.target ?? p.level
    // Include steep roofs and spires above the flag anchor. Replace only
    // the finished rows of an upgrade, keeping the old roof until then.
    const rise = Math.min(70, height(p.kind,target)+8)
    const y = Math.round(10-(rise+10)*progress)
    const row = 71+y
    if (p.job) g.drawImage(buildingSprite(p.kind,p.level,culture,trim),0,0,96,row,-48,-71,96,row)
    g.drawImage(buildingSprite(p.kind,target,culture,trim),0,row,96,84-row,-48,y,96,84-row)
    if (p.kind === 'farm' && p.job) garden(g,p,reduced?0:f.tick)
    const span = tower ? (target === 'volley' ? 32 : 23) : (p.job ? 33 : 27)
    const deck = scaffold(g, span, rise, progress)
    g.restore()
    rect(g, ink, -20, -rise-11, 41, 5)
    rect(g, active ? gold : pal.r, -19, -rise-10, progress*39, 3)
    if (active) {
      g.save()
      g.translate(-span, deck)
      g.scale(.5, .5)
      person(g, 'smith', 'work', step)
      g.restore()
      if (!p.job) {
        g.translate(span, deck)
        g.scale(-.5, .5)
        person(g, 'logger', 'work', reduced ? 0 : (step+3)%8)
      }
    }
  } else {
    g.drawImage(buildingSprite(p.kind,p.level,culture,trim),-48,-71)
    if (p.kind === 'farm') garden(g,p,reduced?0:f.tick)
    g.restore()
    const elapsed = owned && !reduced ? completionAge(f,p) : finishTicks
    if (p.kind === 'farm' && (p.crop?.left===0 || p.coop?.left===0)) {
      oval(g,ink,0,top-9,6,6)
      stamp(g,['..ggg..','.gwwwg.','ggwwwgg','.gwwwg.','..ggg..'],-3,top-11,pal)
    } else {
      const lift = Math.max(0, 8-Math.floor(elapsed/2))
      shaft(g, 4, top+1, 0, -15, gold)
      stamp(g, ['kkkkkkkkkkkk','kccccbbbbbk.','kbbwwbbbkk..','kbbbbbbbbk..','kkkkkkkkkkk.'],
        5, top-13+lift+(step&1), { ...pal, b:seat===undefined?trim.base:playerColor(seat).base, c:trim.light })
    }
    if (elapsed < finishTicks) {
      g.save()
      g.globalAlpha *= Math.min(1,(finishTicks-elapsed)/24)
      for (const x of [-12, 21]) stamp(g, ['..g..','..w..','gwwwg','..w..','..g..'],
        x, top-5-Math.floor(elapsed/3), pal)
      g.restore()
    }
    if (owned && !t.danger && p.kind !== 'barracks' && p.kind !== 'farm') {
      const phase = reduced ? 0 : f.tick%120
      const distance = Math.min(36, phase, Math.max(96-phase, 0))
      g.translate(tower ? -36+distance/2 : -27, 4)
      g.scale(tower && phase>=60 ? -.5 : .5, .5)
      if (!tower) person(g, 'grocer', 'greet', step)
      else if (phase<36) person(g, 'porter', 'loaded', Math.floor(phase/4))
      else if (phase>=60 && phase<96) person(g, 'porter', 'walk', Math.floor((phase-60)/4))
      else person(g, 'porter', 'idle', step)
    }
  }
  g.restore()
  if (owned && building && !reduced && p.kind !== 'farm')
    handcart(g, p, pos, screen(t), h, z, Math.max(0, f.tick-p.start))
}
