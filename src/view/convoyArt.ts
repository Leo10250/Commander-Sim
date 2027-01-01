import { Texture } from 'pixi.js'
import { convoyPosition, HOLD_SECONDS, onRoad, RAID_RADIUS, type IronConvoy } from '../game/ironConvoy'
import { clamp, dist2, TILT, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, rect, stamp, type Brush } from './art'
import { cargo, convoyResult, escorts } from './convoyIntel'
import { fieldLabels, labelFits, originalMasks } from './fieldLabels'
import { draftHorse, shaft, teamPose, wagon, wagonScale } from './frontierPeople'

const ink = '#1c172e', scarlet = '#db3038', wine = '#821b35', gold = '#ffbd41', white = '#fffdeb'
const palette = {
  k: ink, r: scarlet, d: wine, g: gold, w: white, f: '#ff7660', a: '#b46131',
  l: '#ffe792', i: '#e4fbff', s: '#9dc4e2', b: '#587294', n: '#354166',
}
const ingot = [
  '..kkkkkkkkk.', '.kiwwwwwisk.', 'ksssssssbibk', 'kisissssbbnk', 'kbbbbbbbnnnk', 'kkkkkkkkkkkk',
]

// Follow distance along the actual road. A bend, halt or saved game should
// never send the wheels spinning backwards or leave the horse trotting in place.
export function convoyTravel(c: IronConvoy) {
  let d = 0
  for (let i = 1; i < c.leg; i++) d += Math.sqrt(dist2(c.path[i - 1], c.path[i]))
  return d + Math.sqrt(dist2(c.path[c.leg - 1] ?? c, c))
}

function standard(g: Brush, x: number, stride: number) {
  shaft(g, x, -15, 0, -32, gold)
  stamp(g, ['...k...', '..kwk..', '.kwilk.', 'kwiisgk', '.ksbgk.', '..kgk..'], x - 3, -52, palette)
  // Swallowtail flies behind the mast. Keep the anvil fixed at the hoist.
  for (let i = 0; i < 23; i++) {
    const wave = Math.round(Math.sin((stride - i / 3) * Math.PI / 4) * i / 12)
    const y = -45 + wave
    const band = i < 2 || i > 16 ? wine : i < 6 || i > 13 ? scarlet : '#b91d37'
    const cut = Math.max(0, i - 16)
    const h = cut ? 9 - cut : 16
    for (const top of cut ? [y, y + 16 - h] : [y]) {
      rect(g, ink, x - i - 2, top, 1, h)
      rect(g, band, x - i - 2, top + 1, 1, h - 2)
    }
    rect(g, gold, x - i - 2, y + 1, 1, 1)
    rect(g, '#ef8b38', x - i - 2, y + 14, 1, 1)
  }
  stamp(g, [
    '.....wwwwww..', 'wwwwwwwwwwwww', '.illllllllli.', '...ggllllgg..',
    '.....glgg....', '.....glgg....', '....lllllg...', '...llgggggg..',
  ], x - 16, -41, palette)
}

function drawBed(g: Brush, view: number, stride: number) {
  wagon(g, 'trade', stride, view, false, false)
  if (stride % 4 === 2) g.translate(0, -1)
  standard(g, view ? -10 : -14, stride)
  if (!view) stamp(g, [
    '...kkkkkk...', '..kwwiissk..', '.kwisssssbk.', '.krrfrrrrrk.', 'kllllggggggk',
    '.ksbkkkkkkk.', '.kbkkwlkwlk.', '.kbkkkggggk.', '..knbbbbbk..', '.kgkrddrkgk.',
    'krgkrrdrkgdk', 'kkkkkkkkkkkk',
  ], 4, -26, palette)
  const x = view ? -11 : -15
  stamp(g, ingot, x + 5, -24, palette)
  stamp(g, ingot, x, -19, palette)
  stamp(g, ingot, x + 10, -19, palette)
  // Riveted red armour between the rotating wheels.
  stamp(g, [
    'kkkkkkkkk', 'kllgggggk', 'kgrrrrdgk', 'kdrwwrdak', '.krwwrdk.', '.kgrrdgk.',
    '..kgdgk..', '...kgk...', '....k....',
  ], -4, -13, palette)
}

// The live camera and the title vignette use the same cart. In motion
// its axle and hooves advance by distance traveled, as in the main view.
export function drawIronCart(g: Brush, cart?: IronConvoy, moving = false) {
  const pose = cart && teamPose(cart.dir, convoyTravel(cart) / wagonScale, moving)
  const { view, flip, stride, hx, hy } = pose ?? { view: 0, flip: false, stride: 1, hx: 42, hy: 0 }
  const bed = () => {
    g.save()
    if (flip) g.scale(-1, 1)
    drawBed(g, view, stride)
    g.restore()
  }
  g.save()
  if (cart) g.scale(wagonScale, wagonScale)
  shaft(g, 0, -10, hx, hy, gold)
  if (hy >= 0) bed()
  g.save()
  g.translate(hx, hy)
  if (flip) g.scale(-1, 1)
  draftHorse(g, stride, view)
  g.restore()
  if (hy < 0) bed()
  g.restore()
}

const beds = new Map<number, Texture>()
export function ironWagon(view: number, stride: number) {
  const key = (view + 1) * 9 + stride
  let texture = beds.get(key)
  if (texture) return texture
  const g = canvas(88, 72)
  g.translate(44, 54)
  drawBed(g, view, stride)
  texture = Texture.from(g.canvas)
  texture.source.scaleMode = 'nearest'
  beds.set(key, texture)
  return texture
}

type Project = (p: Vec) => Vec

/** Only draw the reported route. It grants no sight along the road. */
export function convoyRoute(g: Brush, c: IronConvoy, project: Project, campKnown: boolean) {
  // A captured manifest shows the public road as far as the market.
  const end = !campKnown && c.campLeg !== undefined ? c.campLeg : c.path.length
  const here = project(c)
  g.save()
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(here.x, here.y)
  for (let i = c.leg; i < end; i++) {
    const p = project(c.path[i])
    g.lineTo(p.x, p.y)
  }
  g.strokeStyle = ink
  g.lineWidth = 5
  g.stroke()
  g.setLineDash([7, 5])
  g.strokeStyle = '#ff8464'
  g.lineWidth = 3
  g.stroke()
  g.setLineDash([])
  // Point along the first readable stretch, even on a winding road with
  // many short steps. Project both axes before taking the screen bearing.
  for (let i = c.leg; i < end; i++) {
    const p = project(c.path[i])
    if (dist2(p, here) < 29 ** 2) continue
    g.translate(here.x, here.y)
    g.rotate(Math.atan2(p.y - here.y, p.x - here.x))
    g.beginPath()
    g.moveTo(17, -5)
    g.lineTo(24, 0)
    g.lineTo(17, 5)
    g.lineWidth = 7
    g.strokeStyle = ink
    g.stroke()
    g.lineWidth = 3
    g.strokeStyle = '#ffcf79'
    g.stroke()
    break
  }
  g.restore()
}

const pin = [
  'kkkkkkkkkkk.............', '.kffffrrrgk.............', '..krrrrrdgk.............',
  '.krrrrdddgk.kkkkkkkk....', 'kkkkkkkkkgkkwwwwwwisk...', '........kgkkisssssbbk...',
  '........kgkkbbbbbbnnk...', '......kkkkkkkkkkkkkkkkk.', '.....kwwwwwiskkwwwwwisk.',
  '.....kissssbbkkissssbbk.', '...kkkkkkkkkkkkkkkkkkkkk', '...kllllgggggggggggggggk',
  '...krffrrrrrrrrrrrrrrrdk', '...kddkkkkkddddddkkkkkdk', '...kkkgggggkkkkkkgggggkk',
  '....kgkkkkkgk..kgkkkkkgk', '....kgkkwkkgk..kgkkwkkgk', '....kgkkkkkgk..kgkkkkkgk',
  '.....kgggggk....kgggggk.', '......kkkkk......kkkkk..',
]

export function convoyPin(g: Brush, c: IronConvoy, project: Project) {
  const { x, y } = project(c)
  stamp(g, pin, x - 12, y - 10, palette)
}

function caption(f: Frame, c: IronConvoy) {
  if (!onRoad(c)) return convoyResult(f, c)
  let cue = escorts(c)
  if (c.state === 'contested' && c.near)
    cue = say('Drive off ' + c.near + (c.near === 1 ? ' guard' : ' guards'), '击退 ' + c.near + ' 名护卫')
  else if (c.state === 'contested' || !c.guards)
    cue = say('Hold ' + HOLD_SECONDS + 's', '守住 ' + HOLD_SECONDS + ' 秒')
  return cargo(c) + ' · ' + cue
}

/** The ring marks the position the player has to hold. Keep the caption
 * outside it and off the hero, including while an escort runs past. */
export function convoyLabels(g: Brush, f: Frame, ox: number, oy: number, z: number) {
  const convoys = f.basin?.journey?.conquest?.rival?.convoys
  if (!convoys?.length || z < .46 || f.outcome !== null) return
  const dpr = g.getTransform().a, width = g.canvas.width / dpr, height = g.canvas.height / dpr
  const original = originalMasks(g)
  const reserved = fieldLabels(g) ?? [...original ?? []]
  if (original) for (const h of f.heroes) if (h.hp) {
    const x = ox + h.x * z, y = oy + h.y * TILT * z
    reserved.push({ left: x - 40, top: y - 54 * z - 22, right: x + 40, bottom: y + 20 * z })
  }
  g.save()
  g.font = '800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const cart of convoys) {
    const c = convoyPosition(cart, f.tick)
    const age = f.tick - c.at
    if ((!onRoad(c) && age >= 210) || visibility(f, 0, c) !== 2) continue
    let x = ox + c.x * z, y = oy + c.y * TILT * z
    if (original) { x = Math.round(x); y = Math.round(y) }
    if (x < 0 || x > width || y < 0 || y > height) continue
    const contested = c.state === 'contested', radius = RAID_RADIUS * z
    const accent = c.state === 'captured' ? gold : contested && !c.near ? '#79ffdf' : '#ff896b'
    g.save()
    if (contested) {
      g.beginPath()
      g.ellipse(x, y, radius, radius * TILT, 0, 0, 2 * Math.PI)
      g.setLineDash([12, 10])
      g.lineWidth = 4
      g.strokeStyle = '#0b1529c9'
      g.stroke()
      g.lineWidth = 2
      g.strokeStyle = accent
      g.stroke()
    } else if (!onRoad(c)) g.globalAlpha *= clamp((210 - age) / 30, 0, 1)
    const text = caption(f, c)
    const half = Math.ceil(g.measureText(text).width / 2) + 11
    const center = clamp(x, half + 4, width - half - 4)
    const left = center - half, right = center + half
    const lift = Math.round(radius * TILT) + 6
    for (const top of [y - lift - 26, y + lift, y - Math.round(76 * z) - 26, y + Math.round(52 * z)]) {
      const bottom = top + 26
      const box = { left, top, right, bottom }
      if (top < 3 || bottom > height - 3 || !labelFits(reserved, box)) continue
      reserved.push(box)
      rect(g, '#0a172df2', left, top, half * 2, 26)
      rect(g, accent, left, top, 3, 26)
      if (contested && !c.near) {
        rect(g, '#37566a', left + 3, bottom - 4, half * 2 - 3, 4)
        rect(g, accent, left + 3, bottom - 4, (half * 2 - 3) * c.progress, 4)
      }
      g.fillStyle = white
      g.fillText(text, Math.round(center) + 1, Math.round(top) + 12)
      break
    }
    g.restore()
  }
  g.restore()
}
