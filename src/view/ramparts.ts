import { Container, Sprite, Texture } from 'pixi.js'
import type { BasinView, Family, Structure } from '../game/content'
import { edgeOf, layout, portal, type Circuit, type Section } from '../game/rampart'
import { TILT, type Side, type Vec } from '../game/model'
import { canvas, colors, lights, rect, random, type Brush } from './art'
import { roads } from './basinTerrain'

const material = (age: number, family: Family | null) => {
  if (age === 0) return ['#402c29', '#70412b', '#b16931', '#e9af57', '#ffe094']
  if (age === 1) return ['#33232a', '#643726', '#995430', '#d48238', '#ffc972']
  if (age === 3) {
    if (family === 'arcane') return ['#28214a', '#514376', '#75649a', '#ae93d7', '#74f3ff']
    if (family === 'savage') return ['#372028', '#70353d', '#a95341', '#eb9b66', '#ffe59b']
    if (family === 'industry') return ['#19243a', '#33465b', '#61788d', '#aebfcc', '#ffcc51']
  }
  return ['#303044', '#525369', '#797d8d', '#b6b2ac', '#e5e4cc']
}
type Condition = 'built' | 'hit' | 'cracked' | 'scaffold' | 'gap'
function state(a: Structure): Condition {
  return !a.hp
    ? 'gap'
    : a.progress < 1
      ? 'scaffold'
      : a.hp < a.max * 0.36
        ? 'cracked'
        : a.hp < a.max * 0.73
          ? 'hit'
          : 'built'
}

// One small nearest-neighbour texture per visible segment and condition.
// The walkable strip of a friendly gate runs exactly between its two posts.
function bake(edge: Section, age: number, family: Family | null, s: Side, open: boolean, phase: Condition) {
  const w = Math.ceil(Math.abs(edge.b.x - edge.a.x) / 4) + 18
  const h = Math.ceil((Math.abs(edge.b.y - edge.a.y) * TILT) / 4) + 34
  const g = canvas(2 * w, 2 * h),
    r = random(89321 + edge.index)
  g.translate(w, h)
  const [ink, dark, mid, top, bright] = material(age, family)
  const height = 6 + age * 3
  const stone = age >= 2,
    broken = phase === 'gap'
  const count = Math.ceil(edge.len / (stone ? 9 : 7))
  const along = (d: number) => ({
    x: (edge.a.x - edge.x + edge.dx * edge.len * d) / 2,
    y: ((edge.a.y - edge.y + edge.dy * edge.len * d) * TILT) / 2,
  })
  const blocks = Array.from({ length: count + 1 }, (_, i) => ({ ...along(i / count), i })).sort(
    (a, b) => a.y - b.y,
  )
  for (const { x, y, i } of blocks) {
    const vary = r()
    if (broken) {
      if (i % 2) rect(g, '#785b3d', x - 2, y, 6, 2)
      if (vary > 0.33) rect(g, vary > 0.57 ? top : mid, x - 1, y - 1, 4, 2)
      continue
    }
    if (edge.gate && open) {
      rect(g, '#947142', x - 6, y - 2, 13, 5)
      rect(g, '#ebc57d', x - 6, y - 1, 13, 3)
      continue
    }
    if (phase === 'scaffold') {
      rect(g, '#63442c', x - 3, y, 7, 2)
      if (i % 3 === 1) rect(g, '#935531', x - 1, y - 10, 2, 11)
      rect(g, '#ecb75a', x - 2, y - 6, 5, 2)
      continue
    }
    const cut = phase === 'cracked' && vary > 0.42 ? 6 : phase === 'hit' && vary > 0.69 ? 3 : 0
    const rise = Math.max(4, height - cut)
    const cap = y - rise
    rect(g, '#78543166', x - 4, y - 2, 14, 8)
    rect(g, ink, x - 5, cap - 3, 11, rise + 6)
    rect(g, dark, x - 4, cap, 9, rise + 1)
    if (stone) {
      for (let j = 0; j < rise; j += 4) {
        rect(g, (i + j) % 3 === 1 ? dark : mid, x - 4, cap + j, 8, 3)
        rect(g, dark, x - 3 + ((i + j / 4) % 2) * 4, cap + j, 1, 3)
      }
      rect(g, mid, x - 5, cap - 2, 10, 4)
      rect(g, top, x - 4, cap - 2, 8, 2)
      if (i % 2 && !cut) {
        rect(g, ink, x - 3, cap - 6, 6, 5)
        rect(g, mid, x - 2, cap - 5, 4, 4)
        rect(g, bright, x - 2, cap - 5, 4, 1)
      }
    } else {
      rect(g, vary < 0.4 ? mid : dark, x - 4, cap - 2, 7, rise + 3)
      rect(g, top, x - 3, cap, 2, rise - 1)
      rect(g, bright, x - 3, cap - 2, 5, 2)
      if (age === 0) rect(g, bright, x - 2, cap - 4, 3, 2)
      if (age === 1 || edge.gate) rect(g, ink, x - 5, cap + 4, 10, 2)
    }
    if (edge.gate && i % 2 === 0) rect(g, colors[s], x - 2, cap - 2, 4, 3)
    if (cut) {
      rect(g, ink, x, cap + 1, 2, 4)
      rect(g, dark, x - 1, cap + 4, 2, 2)
    }
  }
  if (!broken && phase !== 'scaffold') {
    for (const a of edge.gate ? [0.055, 0.945] : [0]) {
      const { x, y } = along(a),
        lift = height + (edge.gate ? 5 : 1)
      rect(g, ink, x - 6, y - lift - 2, 13, lift + 5)
      rect(g, mid, x - 5, y - lift, 11, lift + 1)
      rect(g, dark, x + 2, y - lift, 4, lift + 1)
      rect(g, ink, x - 7, y - lift - 4, 15, 6)
      rect(g, top, x - 6, y - lift - 3, 13, 3)
      rect(g, bright, x - 5, y - lift - 3, 10, 1)
      rect(g, colors[s], x - 2, y - lift + 1, 4, 6)
      if (edge.gate) {
        rect(g, ink, x, y - lift - 13, 1, 10)
        rect(g, colors[s], x + 1, y - lift - 13, 7, 5)
        rect(g, lights[s], x + 1, y - lift - 13, 7, 1)
        rect(g, open ? '#7dffc4' : '#ff9854', x - 2, y - lift + 1, 4, 2)
      }
    }
  }
  const tex = Texture.from(g.canvas)
  tex.source.scaleMode = 'nearest'
  return tex
}

// One reusable patch on the nearer gatepost. Keeping it off the paving
// leaves the walkable opening and the open/closed badges unobscured.
function gatePatch() {
  const g = canvas(12, 10)
  for (let i = 0; i < 10; i++) rect(g, '#3d2930', i, 3 - Math.floor(i / 3), 3, 7)
  for (let i = 0; i < 10; i++) {
    const y = 4 - Math.floor(i / 3)
    rect(g, '#e8a357', i + 1, y, 1, 2)
    rect(g, '#ffda85', i + 1, y + 3, 1, 2)
  }
  for (const x of [2, 9]) {
    const y = x === 2 ? 4 : 2
    for (const row of [y, y + 3]) rect(g, '#6d4032', x, row, 1, 1)
  }
  const tex = Texture.from(g.canvas)
  tex.source.scaleMode = 'nearest'
  return tex
}

export class Ramparts extends Container {
  private art = new Map<string, Texture>()
  private patch?: Texture
  update(v: BasinView | undefined, me: Side, ox: number, oy: number, z: number, w: number, h: number) {
    let count = 0
    const place = (tex: Texture, x: number, y: number, alpha = 1) => {
      let sprite = this.children[count++] as Sprite | undefined
      if (!sprite) {
        sprite = new Sprite()
        sprite.anchor.set(0.5)
        this.addChild(sprite)
      }
      sprite.texture = tex
      sprite.visible = true
      sprite.alpha = alpha
      sprite.position.set(Math.round(x), Math.round(y))
      sprite.scale.set(z * 2)
    }
    const draw = (p: Structure, e: Section, condition: Condition) => {
      const x = ox + e.x * z,
        y = oy + e.y * TILT * z,
        range = (e.len * 0.5 + 62) * z
      if (x < -range || x > w + range || y < -range || y > h + range) return
      const t = v!.teams[p.owner],
        open = p.owner === me && e.gate
      const age = p.progress < 1 ? t.era : (p.tier ?? t.era)
      const family = age === 3 && t.phase ? t.primary : null
      const key = [p.site, p.owner, e.index, age, family, open, condition].join('/')
      let tex = this.art.get(key)
      if (!tex) {
        tex = bake(e, age, family, p.owner, open, condition)
        this.art.set(key, tex)
      }
      place(tex, x, y, condition === 'scaffold' ? 0.83 : 1)
      if (p.scar && e.gate && p.hp === p.max && condition === 'built') {
        const d = e.len * (e.a.y >= e.b.y ? 0.055 : 0.945)
        const px = e.a.x + d * e.dx,
          py = e.a.y + d * e.dy
        place((this.patch ??= gatePatch()), ox + px * z, oy + (py * TILT - 5) * z)
      }
    }
    // Give gates the last pass. The next span starts on the same post
    // and would otherwise hide its banner, badge and repair patch.
    if (v) {
      for (let pass = 0; pass < 2; pass++) {
        for (const p of v.buildings) {
          if (p.vacant || p.span === undefined || (p.kind === 'gate') !== (pass === 1)) continue
          const e = edgeOf(p)!
          const condition = state(p)
          if (
            !p.span &&
            p.progress < 1 &&
            !v.buildings.some((a) => !a.vacant && a.span && a.site === p.site && a.owner === p.owner)
          ) {
            for (const edge of layout(p.site, p.owner)!.edges) draw(p, edge, condition)
          } else draw(p, e, condition)
        }
      }
    }
    for (let i = count; i < this.children.length; i++) this.children[i].visible = false
  }
}

const gold = '#ffe474',
  green = '#8dffbe',
  ink = '#102239'
function line(g: Brush, a: Vec, b: Vec, w: number, color: string) {
  g.lineWidth = w
  g.strokeStyle = color
  g.beginPath()
  g.moveTo(a.x, a.y)
  g.lineTo(b.x, b.y)
  g.stroke()
}
function crossing(g: Brush, e: Section, width: number) {
  const a = portal(e, -1, 42),
    b = portal(e, 1, 42)
  line(g, a, b, width + 3, ink)
  line(g, a, b, width, green)
  for (const i of [1, -1]) {
    const p = portal(e, i, 42),
      q = portal(e, i, 20)
    for (const j of [1, -1]) line(g, p, { x: q.x + j * e.dx * 16, y: q.y + j * e.dy * 16 }, width, green)
  }
}
export function previewCircuit(g: Brush, c: Circuit, scale: number, micro = false) {
  g.save()
  g.beginPath()
  g.moveTo(c.edges[0].a.x, c.edges[0].a.y)
  for (const e of c.edges) g.lineTo(e.b.x, e.b.y)
  g.closePath()
  g.fillStyle = '#84ffbf29'
  g.fill()
  for (const e of c.edges) {
    line(g, e.a, e.b, 7 / scale, ink)
    if (!micro) g.setLineDash([12, 6])
    line(g, e.a, e.b, 4 / scale, e.gate ? green : gold)
    g.setLineDash([])
    if (e.gate) crossing(g, e, 3 / scale)
  }
  g.restore()
}
// Full plan stays visible even when a zoomed-in camera clips the far rampart.
export function planInset(el: HTMLCanvasElement, c: Circuit, v: BasinView) {
  const g = el.getContext('2d')!,
    w = el.width,
    h = el.height
  const dx = Math.max(...c.edges.map((e) => Math.abs(e.a.x - c.center.x))) + 65
  const dy = Math.max(...c.edges.map((e) => Math.abs(e.a.y - c.center.y))) + 65
  const scale = Math.min(w / (2 * dx), h / (2 * dy * TILT))
  g.save()
  g.fillStyle = '#203f41'
  g.fillRect(0, 0, w, h)
  g.translate(w / 2, h / 2)
  g.scale(scale, scale * TILT)
  g.translate(-c.center.x, -c.center.y)
  g.fillStyle = '#32687e'
  g.fillRect(1603, 0, 114, 1860)
  roads((pts, r) => {
    for (let j = 1; j < pts.length; j++)
      line(g, { x: pts[j - 1][0], y: pts[j - 1][1] }, { x: pts[j][0], y: pts[j][1] }, r * 1.25, '#997e58')
  })
  previewCircuit(g, c, scale, true)
  for (const p of [c.center, ...v.buildings.filter((p) => !p.vacant && p.hp && p.span === undefined)]) {
    const a = 5 / scale
    rect(g, ink, p.x - a - 2, p.y - a - 2, 2 * a + 4, 2 * a + 4)
    rect(g, '#f7f1de', p.x - a, p.y - a, 2 * a, 2 * a)
  }
  g.restore()
}
