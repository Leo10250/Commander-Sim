import { Rectangle, Texture } from 'pixi.js'
import type { Side } from '../game/model'

export function canvas(w: number, h: number) {
  const sheet = document.createElement('canvas')
  sheet.width = Math.round(w)
  sheet.height = Math.round(h)
  const g = sheet.getContext('2d')!
  g.imageSmoothingEnabled = false
  return g
}

export type Brush = CanvasRenderingContext2D
export function rect(g: Brush, c: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = c
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function oval(g: Brush, c: string, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = c
  for (let i = -Math.floor(ry); i <= ry; i++) {
    const d = Math.round(rx * Math.sqrt(Math.max(0, 1 - (i / ry) ** 2)))
    g.fillRect(Math.round(x) - d, Math.round(y) + i, 2 * d + 1, 1)
  }
}

export function stamp(g: Brush, rows: string[], x: number, y: number, colors: Record<string,string>) {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    for (let j = 0; j < row.length;) {
      const key = row[j], first = j++
      while (row[j] === key) j++
      if (colors[key]) rect(g, colors[key], x + first, y + i, j - first, 1)
    }
  }
}

export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

export const colors = ['#3679ff', '#f5483d']
export const lights = ['#89e5ff', '#ffae63']
export const darks = ['#193899', '#a2263b']
const steel = { '#': '#15172c', d: '#596688', m: '#9aacc8', h: '#dce6ed', w: '#ffffec', g: '#ffcd49', b: '#813d23' }
const helm = [
  '..#########..',
  '.#wwwhhhmmm#.',
  '#whhhhhmmddd#',
  '#hhhhhmmdddd#',
  '#mmmmmmmmmmm#',
  '#ccccccccccc#',
  '#hhm#########',
  '.#hd##w##w##.',
  '.#md#######..',
  '..########...',
]
const body = [
  '..#hhm#ccc#mm#.',
  '.#hhmd#cgcmmd#.',
  '.#mmd#scgcs###.',
  '..###ccbgb#....',
  '...#d#sscs#....',
  '..#bb######....',
]
const cape = [
  '.......##cc#',
  '.....#llcsc#',
  '...#lllccss#',
  '..#llcccss#.',
  '.#cccscss#..',
  '#gcssssc#...',
  '.#gggss#....',
  '...####.....',
]
const crest = ['..########..','.#llcccccc#.','#ccc##ssssc#','#sc#..####g#','#s#.........']
const shield = [
  '.#######.',
  '#ggggggg#',
  '#glccscg#',
  '#gccgcsg#',
  '#gcgggsg#',
  '#gscgssg#',
  '.#gsssg#.',
  '..#ggg#..',
  '...###...',
]
const sword = [
  '....#....',
  '...#w#...',
  '...#wm#..',
  '...#wm#..',
  '...#wh#..',
  '...#wh#..',
  '...#hm#..',
  '...#hm#..',
  '...#hm#..',
  '.##mmm##.',
  '#ggggggg#',
  '.###b###.',
  '...#b#...',
  '...#g#...',
  '....#....',
]
const axe = [
  '...###......',
  '..#ggg#..##.',
  '.##mmm###wh#',
  '#wwhhmmhhwh#',
  '.##hmmdmmmh#',
  '..#gbg###hd#',
  '...#b#...##.',
  '...#b#......',
  '...#b#......',
  '...#g#......',
  '...#b#......',
  '...#b#......',
  '...#b#......',
  '...#g#......',
  '....#.......',
]
export const POSES = ['idle', 'walk', 'stride', 'cut', 'follow', 'lift', 'guard', 'recoil', 'sprint', 'bash'] as const
export type Pose = typeof POSES[number]
const CELL = 48
export function drawKnight(g: Brush, side: Side, hero: boolean, pose: Pose, glint = false, axeman = false) {
  const c = colors[side], s = darks[side], l = lights[side]
  const p = { ...steel, c, s, l }
  if (glint) Object.assign(p, { c:'#fff5b4',s:'#ffd47d',m:'#fff',d:'#ffcb68',h:'#fff',l:'#fff' })
  const leg = pose === 'stride' || pose === 'sprint' ? 2 : pose === 'walk' ? -1 : 0
  const lift = pose === 'lift'
  oval(g, '#17212858', 0, 0, 9, 2.6)
  rect(g, p['#'], -5 - leg, -4, 5, 5)
  rect(g, p['#'], 1 + leg, -4, 5, 5)
  rect(g, p.b, -4 - leg, -3, 3, 2)
  rect(g, p.b, 2 + leg, -3, 3, 2)
  g.save()
  const attack = pose === 'cut' || pose === 'bash'
  const lean = attack || pose === 'sprint' ? 2 : pose === 'recoil' ? -2 : 0
  g.translate(lean, pose === 'walk' || pose === 'guard' ? 1 : lift ? -1 : 0)
  if (hero) stamp(g, cape, -14 - (pose === 'sprint' ? 2 : 0), -10, p)
  g.save()
  g.translate(lift ? 0 : 6, lift ? -14 : -7)
  const rotation = lift ? -0.6 : pose === 'cut' ? 1.48 : pose === 'follow' ? 1.94 :
    pose === 'guard' ? 0.2 : pose === 'sprint' ? 1.17 : pose === 'walk' ? 0.4 : 0.64
  g.rotate(rotation)
  stamp(g, axeman ? axe : sword, -4, -13, p)
  rect(g, p['#'], -2, -1, 5, 4)
  rect(g, p.m, -1, -1, 3, 3)
  g.restore()
  stamp(g, body, -8, -9, p)
  stamp(g, helm, -6, -18, axeman ? {...p, w:p.g, m:p.c, d:p.s, h:p.l} : p)
  if (hero) {
    stamp(g, crest, -10, -21, p)
    rect(g, p.g, -5, -13, 11, 1)
  }
  const up = pose === 'guard' || pose === 'bash'
  stamp(g, shield, up ? (pose === 'bash' ? 7 : 4) : -7, up ? -12 : -9, p)
  g.restore()
}

// The same cell dimensions and body are used for every rank. A single atlas
// keeps moving between walk, swing and hit poses cheap even for both armies.
export function knightAtlas() {
  const w = CELL * POSES.length, h = CELL * 12
  const g = canvas(w, h * 2)
  for (let row = 0; row < 12; row++) for (const [j, pose] of POSES.entries()) {
    g.save()
    g.translate(j * CELL + 24, row * CELL + 36)
    drawKnight(g, (row & 1) as Side, row < 8 && !!(row & 2), pose, row >= 8 ? !!(row & 2) : !!(row & 4),row >= 8)
    g.restore()
  }
  // Bake a one-pixel rim around the controlled body in the same atlas. It
  // follows every pose and works when the player is controlling infantry.
  const rim = canvas(w,h)
  rim.drawImage(g.canvas,0,0)
  rim.globalCompositeOperation = 'source-in'
  rect(rim, '#fff093',0,0,w,h)
  for (const [x,y] of [[1,0],[-1,0],[0,-1],[0,1]]) g.drawImage(rim.canvas,x,y + h)
  g.drawImage(g.canvas,0,0,w,h,0,h,w,h)
  const base = Texture.from(g.canvas)
  base.source.scaleMode = 'nearest'
  const cells = Array.from({ length: 24 }, (_, row) =>
    Object.fromEntries(POSES.map((p, j) => [p, new Texture({
      source: base.source, frame: new Rectangle(j * CELL, row * CELL, CELL, CELL),
    })])) as Record<Pose, Texture>)
  return (s: Side, commander: boolean, pose: Pose, flash: boolean, axe = false, local = false) =>
    cells[(local ? 12 : 0) + s + (axe ? 8 + (flash ? 2 : 0) : (commander ? 2 : 0) + (flash ? 4 : 0))][pose]
}
