import { TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import type { WildheartView } from '../game/wildheart'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { say } from './insight'
import { enemyHealth } from './enemyHealth'
import { dragonPose } from './dragonPose'
import { mountedFire } from './dragonFX'
import { emberArmor } from './diasporaArt'
import { hoard, saddle, temperName } from './dragonNest'

const ink = '#21162e', gold = '#ffbc3d', ivory = '#fff2b4'
const colors = {
  k: ink, w: ivory, y: gold, f: '#ff7627', o: '#ef3a27',
  d: '#482042', s: '#801c40', m: '#c83237', l: '#ff6f26', t: '#ffc145',
}
const blue = { ...colors, d: '#292c63', s: '#344192', m: '#2578b4', l: '#28d9d8', t: '#beffdc' }
const honey = { ...blue, s: '#824055', m: '#db7c35', l: '#ffcf62', t: '#fff9ce' }
const poses = new Map<number, HTMLCanvasElement>()
type Dot = [number, number]

// Rasterize the wing sails and their scalloped edges in sprite pixels.
// Only the joints move. The ribs and membranes stay connected in flight.
function sail(g: Brush, color: string, points: Dot[]) {
  const ys = points.map(q => q[1])
  const bottom = Math.max(...ys)
  for (let y = Math.min(...ys); y <= bottom; y++) {
    const edges: number[] = []
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length]
      if ((y1 <= y) !== (y2 <= y)) edges.push(Math.round(x1 + (x2 - x1) * (y - y1) / (y2 - y1)))
    }
    edges.sort((a, b) => a - b)
    for (let i = 1; i < edges.length; i += 2) rect(g, color, edges[i - 1], y, 1 + edges[i] - edges[i - 1], 1)
  }
}

export function dragon(friendly: boolean, frame: number, open: boolean, fallen=false, newborn=false) {
  const slot = fallen ? 48 : frame + (open ? 12 : 0) + (newborn ? 49 : friendly ? 24 : 0)
  const ready = poses.get(slot)
  if (ready) return ready
  const g = canvas(110, 90), c = newborn ? honey : friendly ? blue : colors
  const a = frame * Math.PI / 6, flap = (1 - Math.cos(a)) / 2
  const stroke = (color: string, p: Dot, q: Dot, w: number) => {
    const count = Math.max(1, Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))
    for (let i = 0; i <= count; i++) rect(g, color, p[0] + (q[0] - p[0]) * i / count - w / 2,
      p[1] + (q[1] - p[1]) * i / count - w / 2, w, w)
  }
  function wing(far: boolean) {
    const root: Dot = far ? [56, 53] : [52, 54]
    const fold = fallen ? 39 : Math.round(flap * (far ? 24 : 33))
    const wrist: Dot = far ? [72, 13 + fold] : [46, 10 + fold]
    const tips: Dot[] = far ? [[88, 9 + fold], [86, 29 + fold], [77, 45 + fold], [70, 53 + fold], root]
      : [[17, 6 + fold], [3, 24 + fold], [10, 42 + fold], [25, 53 + fold], root]
    for (let i = 1; i < tips.length; i++) {
      const p = tips[i - 1], q = tips[i]
      const notch: Dot = [Math.round((p[0] + q[0] + wrist[0]) / 3), Math.round((p[1] + q[1] + wrist[1]) / 3)]
      const glow: Dot = [Math.round((notch[0] + wrist[0]) / 2), Math.round((notch[1] + wrist[1]) / 2)]
      sail(g, far ? c.s : c.m, [wrist, p, notch, q])
      sail(g, far ? c.m : c.l, [wrist, p, glow, q])
      stroke(ink, p, notch, 1)
      stroke(ink, notch, q, 1)
    }
    tips.forEach((p, i) => {
      const w = i === 0 || i === 4 ? 5 : 3
      stroke(ink, wrist, p, w)
      stroke(far ? c.d : c.s, wrist, p, w - 2)
      if (w > 3) stroke(far ? c.m : c.t, [wrist[0], wrist[1] - 1], [p[0], p[1] - 1], 1)
    })
    oval(g, ink, wrist[0], wrist[1], 4, 4)
    oval(g, c.m, wrist[0], wrist[1], 3, 3)
    stamp(g, ['...kk','..kwk','.kwyk','kwyk.','kyk..'], wrist[0], wrist[1] - 7, c)
  }
  function leg(x: number, y: number, far: boolean) {
    const tilt = Math.round(Math.sin(a + (far ? Math.PI : 0)) * 2)
    const hip: Dot = [x, y], elbow: Dot = [x - 4, y + 7]
    const toe: Dot = fallen ? [x + (x>50?8:-12), y+10] : [x + 4 + tilt, y + 12]
    for (const edge of [true, false]) {
      const color = edge ? ink : far ? c.d : c.s
      stroke(color, hip, elbow, edge ? 7 : 5)
      stroke(color, elbow, toe, edge ? 6 : 4)
    }
    stamp(g, ['kkkkkkkk','kmmmlmlk','kdykykyk','.kwkwkwk','..k.k.k.'], toe[0] - 2, toe[1] - 2, c)
  }
  wing(true)
  leg(46, 55, true)
  leg(62, 53, true)
  // The tapered tail draws an S through the space below the left wing.
  const tail = (t: number): Dot => [Math.round(43 - t * 37),
    Math.round(56 + 12 * Math.sin(t * 3.5) + 4 * t * Math.cos(t * 4 - a))]
  for (const edge of [true, false]) for (let i = 0; i <= 40; i++) {
    const [x, y] = tail(i / 40), r = 7 - Math.round(i * .15)
    oval(g, edge ? ink : c.s, x, y, r + +edge, r + +edge)
    if (!edge) rect(g, c.l, x - 1, y - r + 1, 2, 1)
  }
  const [tx, ty] = tail(1)
  stamp(g, ['...k.k.', '..kykkk', '.kywyfk', 'kfywyok', 'koyyokk', '.kook..', '..kk...'], tx - 4, ty - 6, c)
  oval(g, ink, 50, 55, 18, 11)
  oval(g, c.s, 50, 55, 17, 10)
  oval(g, c.m, 51, 51, 15, 6)
  oval(g, gold, 54, 60, 11, 4)
  for (let x = 45; x < 65; x += 4) rect(g, '#b55526', x, 59, 1, 5)
  const neck = (i: number): Dot => [57 + Math.round(17 * i / 23),
    55 - Math.round((fallen?-5:17) * i / 23 + 4 * Math.sin(i / 8))]
  for (const edge of [true, false]) for (let i = 0; i < 24; i++) {
    const [x, y] = neck(i)
    oval(g, edge ? ink : c.m, x, y, edge ? 9 : 8, edge ? 8 : 7)
    if (!edge) {
      oval(g, i % 5 === 0 ? c.o : gold, x + 5, y + 3, 2, 3)
      rect(g, c.l, x - 5, y - 3, 3, 2)
    }
  }
  for (let i = 3; i < 24; i += 6) {
    const [x, y] = neck(i)
    stamp(g, ['kkk....', 'kyykkk.', '.klffkk','..ksmmk'], x - 11, y - 8, c)
  }
  leg(39, 56, false)
  leg(59, 56, false)
  wing(false)
  if (fallen) g.translate(0,22)
  // Jaw drops and exposes the fire in the throat on the attack frame.
  const chin = open ? 47 : 43
  stamp(g, ['kkkddddddddddddkk', 'kkksmmmmmmmmyyyyk','..kkffffyyyyyyyk.', '....kkkkkkkkkkk..'], 77, chin, c)
  if (open) {
    oval(g, '#f34b18', 86, 44, 9, 3)
    oval(g, '#fff06b', 88, 45, 8, 2)
  }
  stamp(g, [
    'k.............kk......................',
    'kkk..........kkwk.....................',
    '.kwwkk......kkywk.....................',
    '..kywwkkk..kyywk........kk............',
    '...kyyywwkkkywfkkk.....kmk............',
    '....kffyyykyfkkmmkkkkkkllk............',
    '.....kkfffkkmmlttlllmmmlk.............',
    '..kkkkkksmmlttlmmlttlmmlk.............',
    '...kmlttmmlmmmmmmmlttllmk.............',
    '....kkmmmmsmsdddmmmmlllmk..kk.........',
    '.....kksmsmmdkkkddmmmmlmmkkmk.........',
    '...kkksmsllmdkwyykkkmmmllllmkkkkk.....',
    '....kkssmmlmskkyyydkmmmmmmltltllkk....',
    '.....kddssmmmsdkkkkdssmmmmmlkkmmmk....',
    '..kkkmsdddssmlmsssssmlssmmmmddssmk....',
    '...kkssmlmssdmmllmlsssdssmmmmmmsdk....',
    '....kkssmmmssmmmmmmssdkkkkkkkkkkk.....',
    '......kkdssmmssssddkkkwk....kwk.......',
    '........kddssddkkk...kk.....kk........',
    '...........kkkk.......................',
  ], 66, 26, c)
  if (fallen) {
    rect(g,c.s,78,37,9,4)
    rect(g,ink,78,39,8,1)
  }
  poses.set(slot, g.canvas)
  return g.canvas
}

let crag: HTMLCanvasElement | undefined
function nest() {
  if (crag) return crag
  const g = canvas(114, 78)
  oval(g, '#33192e74', 57, 47, 54, 27)
  for (let i = 0; i < 19; i++) {
    const a = i * 2 * Math.PI / 19, x = Math.round(57 + 43 * Math.sin(a)), y = Math.round(46 + 18 * Math.cos(a))
    const h = 6 + i % 4 * 2 + (i > 5 && i < 14 ? 15 : 0)
    sail(g, ink, [[x - 12, y + 4], [x - 4, y - h], [x + 2, y - h - 3], [x + 11, y + 5], [x - 1, y + 9]])
    sail(g, '#52344b', [[x - 9, y + 3], [x - 3, y - h + 1], [x + 8, y + 3], [x, y + 7]])
    sail(g, '#a34649', [[x - 8, y + 1], [x - 3, y - h], [x, y + 1]])
    rect(g, '#f7753e', x - 3, y - h, 4, 2)
    if (i % 3 === 1) stamp(g, ['.kyk.', 'kfyfk', 'kfwfk', '.kok.', '..k..'], x - 2, y - 5, colors)
  }
  for (const [i, color] of [ink, '#86323a', '#ed4c2b', '#ffb41d', '#8e3030', '#361d33'].entries())
    oval(g, color, 57, 46, 43 - i * 3, 18 - i * 1.7)
  for (let i = 0; i < 26; i++) {
    const x = Math.round(57 + Math.cos(i * 2.4) * 35), y = Math.round(46 + Math.sin(i * 2.4) * 13)
    rect(g, ivory, x - 3, y, 5, 1)
  }
  crag = g.canvas
  return crag
}

let shell: HTMLCanvasElement | undefined
export function egg() {
  if (shell) return shell
  const g = canvas(24, 30)
  stamp(g, [
    '........kkkkk.......',
    '.......kwwyyykk.....',
    '.....kkwffooffk.....',
    '....kywfmmmmmmfk....',
    '....kwllsssddsmkk...',
    '...kywlmsddddsmmk...',
    '...kwlmddssysddsk...',
    '..kywlmdsfwyfsdsmk..',
    '..kfmmddoyyyosddmk..',
    '.kylmddsssfsssddsmk.',
    '.kfmddddsdodddsddmk.',
    '.kmmsssfssyssfosdmk.',
    'kfmdsfofdywysyfsdsmk',
    'kmsdsyfsywwwysfsddmk',
    'kmdsdffsywwwysossdsk',
    'kmdssdosdywysdsssdsk',
    'kmsddddsdfffsddddssk',
    'kfmdddddssosddddssmk',
    '.kmsddddddfddddssmk.',
    '.kfssddddsyfddsssmk.',
    '..kmsdddfywwfssssk..',
    '...kfmsssfyfssmmk...',
    '....kfmsssfsmmmk....',
    '.....kkfmmmmfkk.....',
    '.......kkkkkk.......',
  ], 2, 2, colors)
  shell = g.canvas
  return shell
}

// Shared pixel coordinates keep the light and the four real pieces of
// the shell on the same fracture lines.
const spine: Dot[] = [[11,2],[14,6],[9,10],[13,14],[9,18],[15,22],[11,26]]
const left: Dot[] = [spine[2],[7,13],[4,11],[3,13]]
const right: Dot[] = [spine[4],[15,16],[18,18],[21,15]]
const shellPieces: Dot[][] = [
  [[0,0],[11,0],...spine.slice(0,2),...left,[0,13]],
  [[24,0],[11,0],...spine.slice(0,4),...right,[24,15]],
  [[0,13],...[...left].reverse(),...spine.slice(3),[11,30],[0,30]],
  [[24,15],...[...right].reverse(),...spine.slice(5),[11,30],[24,30]],
]
let broken: HTMLCanvasElement[] | undefined
export function brokenShell() {
  return broken ??= shellPieces.map(piece => {
    const g = canvas(24,30)
    g.beginPath()
    for (const [x,y] of piece) g.lineTo(x,y)
    g.closePath()
    g.clip()
    g.drawImage(egg(),0,0)
    // Only the cut through real shell pixels catches the light.
    g.globalCompositeOperation='source-atop'
    g.lineWidth=1.8
    g.strokeStyle=ivory
    g.stroke()
    return g.canvas
  })
}

export function warming(g: Brush, heat: number, tick: number) {
  for (const [index, path] of [spine,left,right].entries()) {
    const progress = (heat - [.07,.65,.81][index]) / [.65,.18,.17][index]
    for (let i=1; i<path.length; i++) {
      const [x,y] = path[i-1], [u,v] = path[i]
      for (let j=0; j<=5; j++) {
        if(i-1+j/5 > progress*(path.length-1))break
        const a=x+(u-x)*j/5, b=y+(v-y)*j/5
        rect(g,index?'#67faf478':'#ffb63773',a-1,b-1,3,3)
        rect(g,heat>.85?'#ffffea':'#ffea99',a,b,1.5,1)
      }
    }
  }
  if (heat>.62) for(let i=0;i<7;i++){
    const t=(tick*.04+i*.619)%1
    rect(g,i%2?'#98fffc':gold,12+Math.sin(i*1.3)*12*t,15-39*t,1.8,2)
  }
}

let wingLayer: Brush | undefined
let fireLayer: Brush | undefined

// The first downstroke lifts a pair of curling gusts. The gold at the
// shell cools to Ember's own colours as the hatchling clears its nest.
function firstFlight(g: Brush, from: Vec, to: Vec, hero: Vec, z: number, age: number) {
  const bend = clamp((to.x - from.x) / 72, -z, z) * 24
  const path = (t: number) => {
    const glide = t*t*(3-2*t), bound = Math.sin(t*Math.PI)
    return {
      x: from.x + (to.x-from.x)*glide + bound*bend,
      y: from.y + (to.y-from.y)*glide - bound*54*z,
    }
  }
  const t = clamp((age-7)/53,0,1)
  const fleck = (x: number, y: number, color: string, size: number) => {
    if (Math.abs(hero.x-x)<20*z && Math.abs(hero.y-16*z-y)<24*z) return
    rect(g,color,x-size*z/2,y-size*z/2,size*z,size*z)
  }
  g.save()
  // Two tapering slipstreams at the wingtips, never a targeting circle.
  const wind = (age-17)/30
  if (wind > 0 && wind < 1) {
    for (const side of [-1,1]) for (let i=0;i<26;i++) {
      const a = wind-i*.012
      if (a<0)break
      const x = from.x + side*(12+68*a)*z
      const y = from.y + (-40+34*Math.sin(a*2.7))*z
      g.globalAlpha = .86*Math.sin(Math.PI*wind)*(1-i/26)
      fleck(x,y,i%5===0?ivory:'#96fff1',3.8-i*.08)
      if(i%3===0)fleck(x+side*6*z,y+z*Math.sin(i*2+wind*7)*16,gold,3)
    }
  }
  const palette = ['#ff9d3d',gold,ivory,'#beffeb','#62fff1','#30cce3']
  for (let i=0;i<37;i++) {
    const behind = i/37, u = t-behind*.53
    if (u < 0) break
    const p = path(u), plume = 6+behind*15
    const x = p.x + Math.sin(i*2.4)*plume*z
    const y = p.y - (17 + Math.sin(i*1.17+age*.2)*plume + behind*14)*z
    g.globalAlpha = (1-behind)*Math.min(1,t*7,(1-t)*4)
    const color = palette[Math.floor(u*5.99)]
    fleck(x,y,color,7-4*behind)
    fleck(x,y-z*5,ivory,3-2*behind)
  }
  g.restore()
  return path(t)
}

function fire(g: Brush, from: Vec, to: Vec, age: number, radius: number, z: number, reduced: boolean) {
  const phase = age / 30
  if (phase < 0) {
    // The bright ring closes in on the exact moment the flame lands.
    g.fillStyle = '#f0262d36'
    g.strokeStyle = ink
    g.lineWidth = 5
    g.beginPath(); g.ellipse(to.x, to.y, radius, radius * TILT, 0, 0, Math.PI * 2); g.fill(); g.stroke()
    g.strokeStyle = '#fff19a'; g.lineWidth = 2; g.stroke()
    g.strokeStyle = '#ff4a31'; g.lineWidth = 4
    const ring = radius * Math.max(.06, Math.min(1, -age / 48))
    g.beginPath(); g.ellipse(to.x, to.y, ring, ring * TILT, 0, 0, Math.PI * 2); g.stroke()
    return
  }
  if (phase >= 1) return
  g.save()
  g.globalAlpha = Math.min(.86, 1.35 - phase * 1.35)
  const t = reduced ? 0 : Math.floor(age / 3)
  for (let layer = 0; layer < 3; layer++) {
    g.fillStyle = ['#e23119', '#ff8e19', '#fff9a1'][layer]
    for (let i = 0; i <= 47; i++) {
      const f = i / 47
      const d = (5 + 17 * f + 4 * Math.cos(i + t)) * (1 - layer * .33) * z
      const x = from.x * (1 - f) + to.x * f, y = from.y * (1 - f) + to.y * f
      g.fillRect(Math.round(x - d), Math.round(y - d * .8 - Math.sin(Math.PI * f) * z * 11), d * 2, d * 1.6)
    }
    // Step each tongue of flame up from a hot base to a windblown tip.
    for (let i = 0; i < 73; i++) {
      const a = i * 2.399, r = radius * Math.sqrt(i / 73) * (.72 + phase * .28)
      const x = to.x + Math.cos(a) * r, y = to.y + Math.sin(a) * r * TILT
      const steps = 5 + Math.floor(3 * Math.sin(t * .67 + i * 3)) - layer
      for(let k=0;k<steps;k++){
        const w = Math.max(1,4-Math.floor(k*.6)-layer)*3*z
        const drift = Math.round(k*.61+1.6*Math.sin(k+.4*t+i))*3*z
        g.fillRect(Math.round(x-w+drift),Math.round(y-k*6*z),w*2,Math.ceil(7*z))
      }
    }
    for(let i=0;i<32;i++){
      const u=((i*31+t*3)%43)/43
      g.fillRect(Math.round(to.x+Math.cos(i*3.43)*radius*u),Math.round(to.y-(u*96+17)*z),3*z,6*z)
    }
  }
  g.restore()
}

export function wildheartArt(g: Brush, f: Frame, screen: (p: Vec) => Vec, z: number, reduced: boolean, visualTick=f.tick) {
  const v: WildheartView | undefined = f.basin?.journey?.dragon
  if (!v) return
  const time = reduced ? 0 : f.tick, h = f.heroes[0], hero = screen(h)
  // Feather just the overlapping pixels without cutting into unrelated
  // effects, markers or the fog below. Keep the rest of the sprite opaque.
  function aroundHero(layer: Brush, center: Vec, paint: (target: Brush) => void) {
    const width = layer.canvas.width, x = center.x - width * z / 2, y = center.y - width * z / 2
    layer.clearRect(0, 0, width, width)
    layer.save()
    layer.setTransform(1 / z, 0, 0, 1 / z, -x / z, -y / z)
    paint(layer)
    layer.translate(hero.x, hero.y - 17 * z)
    layer.scale(z, 1.25 * z)
    const gap = layer.createRadialGradient(0, 0, 16, 0, 0, 47)
    gap.addColorStop(0, '#000f'); gap.addColorStop(1, '#0000')
    layer.globalCompositeOperation = 'destination-out'
    layer.fillStyle = gap
    layer.fillRect(-48, -48, 96, 96)
    layer.restore()
    g.drawImage(layer.canvas, x, y, width * z, width * z)
  }
  g.save()
  g.imageSmoothingEnabled = false
  g.font = '800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.lineJoin = 'round'
  g.textAlign = 'center'
  function badge(p: Vec, text: string, color: string, bar?: number) {
    if (z < .52) return
    const x = Math.round(p.x), y = Math.round(p.y)
    g.strokeStyle = '#1c1326'; g.lineWidth = 4
    g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y)
    if (bar !== undefined) {
      rect(g, ink, x - 32, y + 4, 64, 7)
      rect(g, color, x - 30, y + 6, 60 * Math.min(1, bar), 3)
    }
  }
  if (visibility(f, 0, v.nest)) {
    const p = screen(v.nest)
    const near = dist2(f.heroes[0], v.nest) < 135 ** 2
    if (near) g.globalAlpha = .48
    g.drawImage(nest(), p.x - 114 * z, p.y - 92 * z, 228 * z, 156 * z)
    g.globalAlpha = 1
    for (let i = 0; i < 23; i++) {
      const age = (i * 11 + time * .76) % 83
      rect(g, i % 3 ? gold : ivory, p.x + z * (78 * Math.cos(i * 2.4) + 4 * Math.sin(age / 7)),
        p.y + z * (33 * Math.sin(i * 2.4) - age), 3 * z, 4 * z)
    }
  }
  if(!v.plundered && visibility(f,0,v.gold)===2){
    const p=screen(v.gold)
    g.save()
    g.translate(p.x,p.y)
    g.scale(z,z)
    hoard(g,time)
    g.restore()
    badge({x:p.x,y:p.y-46*z},say('Vesper’s hoard','维斯帕的宝藏'),gold)
  }

  function draw(actor: Vec & { dir: number }, friendly: boolean, young: boolean,
    attack?: WildheartView['strike'], hp?: number) {
    let p = screen(actor)
    const flip = Math.cos(actor.dir) < 0 ? -1 : 1
    const since = f.tick - v!.changed
    const emerging = young && !reduced && since >= 0 && since < 60 &&
      visibility(f,0,v!.egg)===2 && dist2(actor,v!.egg)<490**2
    if (emerging) {
      if (since < 7 && !attack) return
      const at = screen(v!.egg)
      p = firstFlight(g,{ x:at.x+30*z, y:at.y-12*z },p,hero,z,since)
    }
    const age = attack ? f.tick - attack.at : -1000
    // Folded against the shell at tick seven, fully spread at tick 18.
    const source=friendly?-1:-2-v!.mother!
    const flight=dragonPose(f,source,reduced,visualTick)
    const pose=flight.frame,scale=z*flight.scale,lift=flight.height*z
    g.fillStyle = '#22162b55'; g.beginPath()
    g.ellipse(p.x, p.y, scale * 25, scale * 6, 0, 0, Math.PI * 2)
    g.fill()
    const body = (target: Brush) => {
      target.save()
      target.translate(Math.round(p.x), Math.round(p.y - lift))
      target.rotate(flight.tilt)
      target.scale(flip * scale, scale)
      const open = flight.open || age >= -14 && age < 26
      target.drawImage(dragon(friendly, flight.down?6:pose, open), -52, -72)
      if(friendly && !young && f.basin?.journey?.diaspora?.armored)emberArmor(target,reduced?0:f.tick)
      if(friendly && !young)saddle(target,time,v!.temper,flight.mounted,flight.scale,open)
      if(flight.down) {
        for(let i=0;i<3;i++){
          const t=time*.15+i*2*Math.PI/3
          rect(target,ivory,28+Math.cos(t)*14,-46+Math.sin(t)*4,4,3)
        }
      }
      if (emerging && since < 37) {
        target.globalAlpha *= clamp((37-since)/22,0,1)
        target.drawImage(dragon(true, pose, open, false, true), -52, -72)
      }
      target.restore()
    }
    const dy = p.y - lift - hero.y
    if (!flight.mounted && Math.abs(p.x - hero.x) < 52 * scale + 16 * z && dy > -41 * z && dy < 68 * scale)
      aroundHero(wingLayer ??= canvas(256, 256), { x: p.x, y: p.y - lift - 35 * scale }, body)
    else body(g)
    if (attack) {
      const from = { x: p.x + flip * scale * 44, y: p.y - lift - 28 * scale }, to = screen(attack)
      const spray = (target: Brush) => fire(target, from, to, age, attack.radius * z, z, reduced)
      if (age < 0) spray(g)
      else aroundHero(fireLayer ??= canvas(768, 768), { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, spray)
    }
    const label = { x: p.x, y: p.y - 80 * scale - flight.labelHeight*z }
    if (Math.abs(label.x - hero.x) < 48 && Math.abs(label.y - hero.y + 15 * z) < 44 * z)
      label.y = hero.y - 70 * z
    if(flight.mounted){
      if(v!.jet){
        const to=screen(v!.jet)
        g.save()
        g.translate(p.x,p.y);g.scale(z,z)
        mountedFire(g,{x:flip*43*flight.scale,y:-flight.height-28*flight.scale},
          {x:(to.x-p.x)/z,y:(to.y-p.y)/z},time,reduced)
        g.restore()
      }
      return
    }
    const name=friendly?say('Ember','烬翼')+(v!.temper?' · '+temperName(v!.temper):''):
      flight.down?say('Vesper · Grounded','维斯帕 · 坠地'):say('Vesper','维斯帕')
    if(!emerging)badge(label,name,
      friendly || v!.warden ? '#77f9ee' : '#ffb46e', friendly ? hp : undefined)
    if (!friendly && hp !== undefined) enemyHealth(g, label.x, label.y + 6, 60, hp)
  }
  const mother = f.basin!.creatures.find(m => m.id === v.mother)
  if (v.warden && visibility(f,0,v.warden)===2)draw(v.warden,false,false)
  else if (mother?.hp && visibility(f,0,mother)===2) draw(mother, false, false, v.strike, mother.hp / mother.max)
  if (v.ally && visibility(f,0,v.ally)===2) {
    draw(v.mounted?h:v.ally, true, v.stage === 'hatched', v.breath, v.stage === 'hatched' ? v.growth : undefined)
    if (v.stage==='grown' && f.tick - v.changed < 55 && !reduced) {
      const radius = Math.max(0, f.tick - v.changed) * 2.6 * z
      const p = screen(v.ally)
      for (let i = 0; i < 23; i++) rect(g, i % 2 ? gold : ivory,
        p.x + Math.sin(i * 2.4) * radius, p.y - 43 * z + Math.cos(i * 2.4) * radius, z * 5, z * 5)
    }
  }
  // The objective stays in front of wings and flame, even if Vesper
  // swoops directly across the nest on her way back from a hunt.
  if (v.stage !== 'hatched' && v.stage !== 'grown' && visibility(f, 0, v.egg) === 2) {
    const carried = v.stage === 'carried'
    const take = carried ? (reduced ? 1 : Math.min(1,(f.tick-v.changed)/21)) : 0
    const primed = carried && !reduced ? clamp((v.heat-.76)/.24,0,1) : 0
    const knock = primed * Math.sin(time*.61) ** 8
    const size = z * (2 - .81*take + .43*primed + .13*knock)
    const p = screen(carried && take<1 && dist2(h,v.nest)<180**2?v.nest:v.egg)
    const x = p.x+(hero.x+30*z-p.x)*take
    const y = p.y+(hero.y-p.y)*take-z*(35-15*take+Math.sin(time/11)*3+Math.sin(take*Math.PI)*46+10*primed+3*knock)
    const glow = g.createRadialGradient(x, y, 1, x, y, 28 * size)
    glow.addColorStop(0, '#ffd214ce')
    if(primed>.65)glow.addColorStop(.41,'#9dffeb85')
    glow.addColorStop(1, '#ff6b0000')
    g.fillStyle = glow
    g.fillRect(x - size * 29, y - size * 29, size * 58, size * 58)
    g.save()
    g.translate(x,y)
    if(primed)g.rotate(primed*.25*Math.sin(time*.61)*Math.cos(time*.17))
    g.scale(size,size);g.translate(-12,-15)
    g.drawImage(egg(),0,0)
    if(v.heat>0)warming(g,v.heat,time)
    g.restore()
    if(!carried)badge({ x:p.x, y:p.y - 81*z }, say('Dragon egg', '龙蛋'), ivory)
  }
  if (v.strike && f.tick < v.strike.at && h.hp && dist2(v.strike, h) <= v.strike.radius ** 2) {
    badge({ x: hero.x, y: hero.y + 43 * z }, say('Space · Dodge', '空格 · 闪避'), '#fff68e')
  }
  g.restore()
}
