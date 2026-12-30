import type { Frame, Vec } from '../game/model'
import type { Project, ProjectKind } from '../game/opening'
import { visibility } from '../game/vision'
import { canvas, guardEmblem, oval, rect, stamp, type Brush } from './art'
import { scene } from './bridgeLife'
import { person, shaft } from './frontierPeople'
import { goodColor } from './wealthNames'

const ink = '#1a1630', gold = '#ffbf4b', cream = '#fff2bb', timber = '#864238'
const pal = { k: ink, g: gold, w: cream, b: '#2964d4', c: '#8bebff', r: '#ee433a' }

function house(g: Brush, kind: ProjectKind) {
  const tower = kind === 'tower', heal = kind === 'infirmary'
  const w = tower ? 12 : 20, h = tower ? 31 : 20
  oval(g, '#28233966', 1, 1, w + 7, 6)
  rect(g, ink, -w-2, -h-1, w*2+5, h+4)
  rect(g, '#d88c5e', -w, -h, w*2+1, h)
  rect(g, '#ffdfa3', -w, -h, w*2-4, h-3)
  for (const x of [-w, -7, 6, w-2]) rect(g, timber, x, -h, 3, h)
  for (const x of [-w+5, w-5]) {
    rect(g, ink, x-2, -12, 5, 7)
    rect(g, gold, x-1, -11, 3, 5)
    rect(g, cream, x-1, -11, 2, 3)
  }
  rect(g, ink, -5, -13, 11, 15)
  rect(g, timber, -4, -11, 9, 11)
  rect(g, gold, 1, -6, 2, 2)
  if (tower) {
    rect(g, ink, -17, -34, 35, 16)
    rect(g, timber, -15, -25, 31, 5)
    rect(g, gold, -16, -25, 33, 2)
    for (const x of [-12, -3, 6]) rect(g, gold, x, -31, 7, 4)
    shaft(g, -9, -2, 18, -16, timber)
    shaft(g, 9, -2, -18, -16, timber)
  }
  const dark = heal ? '#12706f' : '#1f3994', light = heal ? '#28c1a7' : '#4184ef'
  const top = tower ? -32 : -17
  for (let row = 0; row < 4; row++) {
    const x = w + 5 - row*3, y = top - row*3
    rect(g, ink, -x-1, y-4, 2*x+3, 6)
    rect(g, dark, -x, y-3, 2*x+1, 4)
    for (let i = -x; i < x-3; i += 5) rect(g, light, i, y-3, 4, 3)
  }
  rect(g, gold, -w+4, top-12, w*2-7, 2)
  if (heal) {
    stamp(g, ['..kkkkk..','..kwwwk..','kkkwwwkkk','kwwwwwwwk','kwwwwwwwk',
      'kwwwwwwwk','kkkwwwkkk','..kwwwk..','..kkkkk..'], -4, -24, pal)
  } else {
    g.translate(-6, tower ? -24 : -27)
    guardEmblem(g, pal.b, '#15358c')
  }
}

const portraits = new Map<ProjectKind, string>()
export function projectArt(kind: ProjectKind): string {
  let image = portraits.get(kind)
  if (!image) {
    const g = canvas(62, 56)
    g.translate(31, 47)
    scene(g, 'firstTown/' + kind, b => house(b, kind))
    image = '<img alt="" src="' + g.canvas.toDataURL() + '">'
    portraits.set(kind, image)
  }
  return image
}

export function firstTown(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean) {
  const o = f.basin!.journey!.opening!, towns = f.basin!.frontier!.towns
  if (!o.works.length) return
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

function construction(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean, p: Project) {
  const pos = screen(p), t = f.basin!.frontier!.towns[p.town]
  if (pos.x < -120*z || pos.x > innerWidth+120*z || pos.y < -100*z ||
      pos.y > innerHeight+140*z || visibility(f, 0, p) !== 2) return
  const tower = p.kind === 'tower', top = tower ? -46 : -30, step = reduced ? 0 : Math.floor(f.tick/6) % 8
  const age = Math.max(0, (p.paused ?? f.tick) - p.start)
  const built = Math.min(1, age/(p.done - p.start)), owned = t.owner === 0 && p.paused === undefined
  const h = screen(f.heroes[0])
  g.save()
  g.translate(Math.round(pos.x), Math.round(pos.y))
  g.scale(2*z, 2*z)
  g.imageSmoothingEnabled = false
  if (Math.abs(h.x-pos.x) < 65*z && h.y > pos.y-110*z && h.y < pos.y+39*z) g.globalAlpha *= .34
  g.save()
  if (!owned) g.globalAlpha *= .5
  if (built < 1) {
    g.beginPath()
    g.rect(-40, Math.round(top*built), 80, 64)
    g.clip()
  }
  scene(g, 'firstTown/' + p.kind, b => house(b, p.kind))
  g.restore()
  if (built < 1) {
    for (const x of [-20, 20]) shaft(g, x, 1, 0, -23, gold)
    shaft(g, -22, -17, 44, 0, gold)
    rect(g, ink, -20, top-6, 41, 5)
    rect(g, owned ? gold : pal.r, -19, top-5, 39*built, 3)
    if (owned) {
      g.save()
      g.translate(-28, 5)
      g.scale(.5, .5)
      person(g, 'smith', 'work', step)
      g.restore()
      g.translate(29, 3)
      g.scale(-.5, .5)
      person(g, 'logger', 'work', reduced ? 0 : (step+3)%8)
    }
  } else {
    shaft(g, 4, top+1, 0, -15, gold)
    stamp(g, ['kkkkkkkkkkkk','kccccbbbbbk.','kbbwwbbbkk..','kbbbbbbbbk..','kkkkkkkkkkk.'],
      5, top-13+(step&1), owned ? pal : { ...pal, b: pal.r, c: gold })
    // Only the two posted wardens should appear at the barracks.
    if (owned && !t.danger && p.kind !== 'barracks') {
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
  if (owned && built < 1 && !reduced) handcart(g, p, pos, screen(t), h, z, age)
}
