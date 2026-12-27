import { Container, Sprite, Texture } from 'pixi.js'
import { CAMPS, MID, SIDES, TILT, type Side, type Vec } from '../game/model'
import { keyVillage, workingTech } from '../game/map'
import type { BasinView, Family, Path } from '../game/content'
import { canvas, oval, random, rect, stamp, type Brush } from './art'
import { roads } from './basinTerrain'

const span = 325,
  resolution = 1.7
function farm(g: Brush, x: number, y: number, seed: number) {
  const r = random(seed)
  oval(g, '#66934a', x, y, 30, 18)
  for (let i = -3; i <= 3; i++) {
    const w = 23 - Math.abs(i)
    for (let j = -w; j < w; j += 3) {
      const px = x + j + i * 2,
        py = y + i * 4
      rect(g, '#774c2e', px, py - 2, 4, 5)
      rect(g, '#b87a3c', px, py - 2, 4, 3)
      rect(g, i % 2 ? '#b9b948' : '#ddae48', px + 1, py - 3, 2, 4)
      if (r() > 0.25) rect(g, i % 2 ? '#e9e86b' : '#ffe080', px + 1, py - 4, 2, 2)
    }
  }
  for (const i of [-27, -15, -3, 9, 21]) {
    rect(g, '#70432a', x + i, y + 13, 13, 2)
    rect(g, '#865735', x + i, y + 9, 3, 9)
    rect(g, '#f4d578', x + i, y + 9, 2, 2)
  }
}

// Static decoration is baked once per occupied patch. Road segments come
// directly from the terrain generator. No new collision or river crossing.
function pave(at: Vec, era: number, home: boolean, family: Family | null, path: Path | null, online: boolean) {
  const n = Math.ceil((span * 2) / resolution),
    g = canvas(n, n)
  g.translate(n / 2, n / 2)
  const seed = Math.round(at.x + at.y * 100),
    r = random(seed)
  const stone = era > 1
  roads((points, radius) => {
    const lines = stone ? Math.max(2, Math.floor(radius / 5)) : 2
    for (let j = 1; j < points.length; j++) {
      const [x, y] = points[j - 1],
        dx = points[j][0] - x,
        dy = points[j][1] - y
      const steps = Math.ceil(Math.hypot(dx, dy) / 11)
      for (let i = 0; i < steps; i++) {
        const a = x + (i * dx) / steps - at.x,
          b = y + (i * dy) / steps - at.y
        const distance = Math.hypot(a, b)
        if (distance > span || distance < 48) continue
        const step = Math.atan2(dy * TILT, dx)
        const nx = -Math.sin(step),
          ny = Math.cos(step)
        for (let k = 0; k < lines; k++) {
          if (distance > span - 68 && (span - distance) / 68 < r()) continue
          const across = (k - (lines - 1) / 2) * (stone ? 4 : 11)
          const px = a / resolution + across * nx,
            py = (b * TILT) / resolution + across * ny
          const w = 4 + Math.floor(r() * 4),
            shift = (k % 2) * 2
          if (!stone) {
            rect(g, '#bb9553', px, py, 4, 2)
            rect(g, '#f1d58c', px, py - 2, 4, 2)
          } else {
            rect(g, '#8a7868', px + shift, py, w, 4)
            rect(g, era === 3 ? '#cad1d0' : r() > 0.5 ? '#c6b599' : '#d4c3a5', px + shift, py - 1, w - 1, 4)
            rect(g, family === 'industry' ? '#dbe5ed' : '#fff0bf', px + shift, py - 1, w - 2, 1)
            if (k === 0 && i % 7 === 1 && family) {
              if (family === 'arcane') {
                for (let u = -2; u <= 2; u++)
                  rect(g, online ? '#9c67ca' : '#92838f', px + u, py - 2 + Math.abs(u), 1, 5 - 2 * Math.abs(u))
                rect(g, online ? '#f5ebff' : '#d2ccd6', px, py - 1, 1, 3)
              } else if (family === 'industry') {
                rect(g, '#566276', px + shift, py, 5, 1)
                rect(g, '#ebeee2', px + shift + 3, py - 1, 1, 2)
              } else {
                for (let u = 0; u < 3; u++) rect(g, '#a95635', px + 2 * u, py - (u % 2), 1, 3)
              }
            }
          }
        }
      }
    }
  })
  g.save()
  // Mirror the hinterland. Keep all decoration on grass behind its own
  // settlement and away from the footprint row, river and capture circle.
  g.scale(at.x > MID.x ? -1 : 1, 1)
  farm(g, -91, home ? 38 : 35, seed)
  if (era > 1) farm(g, -102, home ? 66 : 63, seed + 1)
  if (family) workyard(g, family, path, online)
  g.restore()
  const texture = Texture.from(g.canvas)
  texture.source.scaleMode = 'nearest'
  return texture
}

export class Districts extends Container {
  private cache = new Map<number, { key: string; texture: Texture }>()
  update(view: BasinView | undefined, ox: number, oy: number, z: number, w: number, h: number) {
    let count = 0
    if (view) {
      const parcel = (p: Vec, s: Side, id: number) => {
        const era = view.teams[s].era
        if (!era) return
        const x = ox + p.x * z,
          y = oy + p.y * z * TILT,
          clip = span * z
        if (x < -clip || y < -clip || x > w + clip || y > h + clip) return
        const t = view.teams[s],
          family = t.phase ? t.primary : null,
          branch = t.phase >= 2 ? t.path : null
        const online = workingTech(view, s) >= Math.min(2, t.phase)
        const key = [s, era, family, branch, online].join('/')
        const prior = this.cache.get(id)
        const grounds = prior?.key === key ? prior.texture : pave(p, era, id < 0, family, branch, online)
        if (prior?.texture !== grounds) {
          prior?.texture.destroy(true)
          this.cache.set(id, { key, texture: grounds })
        }
        let sprite = this.children[count++] as Sprite | undefined
        if (!sprite) {
          sprite = new Sprite()
          sprite.anchor.set(0.5)
          this.addChild(sprite)
        }
        sprite.texture = grounds
        sprite.visible = true
        sprite.scale.set(z * resolution)
        sprite.position.set(Math.round(x), Math.round(y))
      }
      for (const s of SIDES) parcel(CAMPS[s], s, -1 - s)
      view.sites.forEach((v, i) => {
        if (v.owner !== -1 && (keyVillage(v) || v.name === 'outpost')) parcel(v, v.owner, i)
      })
    }
    for (let i = count; i < this.children.length; i++) this.children[i].visible = false
  }
}
// Low relief scenery only. No flags, health bars or fake collision.
function workyard(g: Brush, family: Family, path: Path | null, online: boolean) {
  const palette = {
    '#': '#473542',
    s: '#798394',
    d: '#4d6276',
    w: '#ffebc1',
    l: '#f8ffe5',
    b: '#82553e',
    r: '#b67443',
    e: '#d98e32',
    p: '#8447bd',
    m: '#d286ff',
    v: '#42286e',
    a: online ? '#64f4eb' : '#73878a',
    f: online ? '#ff762c' : '#9a6441',
    g: '#668a3f',
  }
  g.save()
  g.translate(-88, -34)
  oval(g, '#6d874a', 0, 0, 32, 14)
  if (family === 'industry') {
    for (let i = -2; i < 3; i++) {
      rect(g, '#62717c', i * 10 - 6, -6, 10, 13)
      rect(g, '#a6adb3', i * 10 - 6, -7, 9, 13)
      rect(g, '#cbc7b7', i * 10 - 5, -5, 2, 2)
    }
    if (path === 'alien') {
      oval(g, '#31385c', 0, -4, 20, 9)
      oval(g, palette.a, 0, -6, 17, 7)
      oval(g, '#546c98', 0, -7, 13, 6)
      stamp(
        g,
        ['...###...', '..#lal#..', '.#laaad#.', '#aaaaadd#', '.ddaaadd.', '..ddddd..', '...#a#...'],
        -5,
        -16,
        palette,
      )
    } else {
      for (const x of [-23, -9, 5])
        stamp(
          g,
          [
            '.#########.',
            '#lsllllssd#',
            '#sssssddds#',
            '#dwwdddeed#',
            '#dwwdddeed#',
            '#ddddddddd#',
            '.#########.',
          ],
          x,
          -7,
          palette,
        )
      if (path === 'modern')
        for (const x of [10, 18])
          stamp(
            g,
            [
              '######',
              '#ssss#',
              '#dddd#',
              '#lssl#',
              '#dddd#',
              '#ssss#',
              '#dddd#',
              '#lssl#',
              '#dddd#',
              '#dddd#',
              '#dddd#',
              '######',
            ],
            x,
            -19 - (x % 5),
            palette,
          )
    }
  } else if (family === 'arcane') {
    if (path === 'mythic') {
      for (let i = 0; i < 5; i++) oval(g, i % 2 ? '#cb8641' : '#774027', 0, -i * 1.4, 24 - i * 2, 10 - i * 0.6)
      for (const x of [-9, 3, 10]) {
        oval(g, '#5c3550', x, -10, 6, 9)
        oval(g, '#ffdc8c', x, -11, 5, 8)
        rect(g, '#fff5c4', x - 3, -16, 3, 4)
        rect(g, '#dc8650', x + 1, -11, 3, 3)
      }
      rect(g, '#ac6036', -20, -3, 36, 3)
    } else {
      const crystal = [
        '....p....',
        '...pmp...',
        '..plmmp..',
        '.pllmmpp.',
        'pllmmmppv',
        'plmmmmppv',
        'pmmmmpppv',
        '.pmmpppv.',
        '..ppppv..',
        '...ppv...',
        '....v....',
      ]
      for (const x of [-23, -10, 8]) stamp(g, crystal, x, -11 + Math.floor(x / 5), palette)
      if (path === 'magic') {
        g.save()
        g.scale(1.8, 2)
        stamp(g, crystal, -6, -15, palette)
        g.restore()
      }
    }
  } else {
    oval(g, '#9d6c3b', 0, -1, 24, 9)
    for (const x of [-21, -13, -5, 3, 11, 19])
      stamp(g, ['..w..', '.www.', '.bbb.', '.rbb.', '.rbb.', '.rbb.', '.bbb.', '.bbb.'], x, -14, palette)
    rect(g, '#71442e', -20, -3, 40, 3)
    stamp(
      g,
      ['.www..www.', 'wwlwwwwlww', 'w.wwwwww.w', '..w##w##..', '...wwww...', '...w.w....'],
      -20,
      -6,
      palette,
    )
    if (path === 'monster')
      stamp(
        g,
        [
          'p......p..',
          'ppv..vpp..',
          'vpmmmmppv.',
          '.plmmmlpp.',
          '.p##m##pv.',
          'vpppppppv.',
          'vpwpppwpv.',
          'v...v...v.',
        ],
        6,
        -8,
        palette,
      )
    if (path === 'horde')
      for (const x of [-26, 21])
        stamp(
          g,
          ['....e.', '..ef..', '.effe.', '.efwe.', 'efwwe.', '.fwef.', 'brrbbb', '.b..b.'],
          x,
          -6,
          palette,
        )
  }
  g.restore()
}
