import { Container, Sprite, Texture } from 'pixi.js'
import { TYPES, type BasinView, type Family, type Legend, type Structure } from '../game/content'
import { materials } from './legendArt'
import { edgeOf, flatDistance, layout, portal, type Circuit, type Section } from '../game/rampart'
import { BANK } from '../game/atlas'
import { FIELD, MID, TILT, clamp, type Frame, type Side, type Vec } from '../game/model'
import { canvas, colors, darks, lights, rect, random, type Brush } from './art'
import { roads } from './basinTerrain'
import { playerColor, postSeat } from './playerColors'
import { flagKey, kingdomBanner, playerPennant } from './townFlags'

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

// The visual kit follows the civilization immediately. A segment's original
// tier and damage remain intact. Retraction is cosmetic, never collision.
function bake(
  edge: Section,
  age: number,
  family: Family | null,
  s: Side,
  ally: boolean,
  lift: number,
  phase: Condition,
  legend?: Legend,
  banner?: ReturnType<typeof kingdomBanner>,
  moon?:1|2,
) {
  const w = Math.ceil(Math.abs(edge.b.x - edge.a.x) / 4) + 21
  const h = Math.ceil((Math.abs(edge.b.y - edge.a.y) * TILT) / 4) + 51
  const g = canvas(2 * w, 2 * h),
    r = random(89321 + edge.index)
  g.translate(w, h)
  // The owner colours the entire circuit. Keep the civilization's profile
  // and reserve legend colours for details on the towers.
  const broken = phase === 'gap'
  const ink = '#20162e'
  const dark = broken ? '#595458' : moon ? moon===2?'#4c4a68':'#644656' : banner?.dye.dark ?? darks[s]
  const mid = broken ? '#918b88' : moon ? moon===2?'#afaec6':'#b89981' : banner?.dye.base ?? colors[s]
  const top = broken ? '#d7d1c8' : moon ? moon===2?'#e8ebff':'#ffe2ac' : banner?.dye.light ?? lights[s]
  const bright = banner?.shared ? playerColor(1).base : top
  const accent = moon ? '#ffbe58' : legend ? materials[legend].a : family === 'industry' ? '#ffb139' : '#fff5cb'
  const height = [10, 14, 17, 20][age]
  const bone = family === 'savage',
    steel = family === 'industry',
    rune = family === 'arcane'
  const count = Math.ceil(edge.len / (age ? 11 : 8))
  const along = (d: number) => ({
    x: (edge.a.x - edge.x + edge.dx * edge.len * d) / 2,
    y: ((edge.a.y - edge.y + edge.dy * edge.len * d) * TILT) / 2,
  })
  const blocks = Array.from({ length: count + 1 }, (_, i) => ({ ...along(i / count), i })).sort(
    (a, b) => a.y - b.y,
  )
  const tile = (x: number, y: number, w: number, h: number, c: string) => rect(g, c, x, y, w, h)
  const gem = (x: number, y: number, n: number, c: string) => {
    for (let i = -n; i <= n; i++) {
      const a = Math.floor((n - Math.abs(i)) * 0.66)
      tile(x - a, y + i, 2 * a + 1, 1, c)
    }
  }
  for (const { x, y, i } of blocks) {
    const vary = r()
    if (broken) {
      tile(x - 6, y - 1, 13, 4, '#36253786')
      for (let j = 0; j < 3; j++) {
        const a = x + Math.round(r() * 12) - 6,
          b = y + Math.round(r() * 6) - 4
        tile(a, b, 5, 3, ink)
        tile(a + 1, b, 3, 2, j ? mid : dark)
        tile(a + 1, b, 2, 1, top)
      }
      if (i === 1 || i === count - 1) {
        tile(x - 4, y - 6, 9, 8, ink)
        tile(x - 3, y - 5, 7, 6, mid)
        tile(x - 3, y - 6, 4, 2, top)
      }
      continue
    }
    if (phase === 'scaffold') {
      tile(x - 4, y, 9, 2, '#63442c')
      if (i % 3 === 1) tile(x - 1, y - 10, 2, 11, '#935531')
      tile(x - 2, y - 6, 5, 2, '#ecb75a')
      continue
    }
    if (edge.gate) {
      tile(x - 7, y - 2, 15, 5, age ? dark : '#947142')
      tile(x - 7, y - 1, 15, 3, age ? top : '#efce84')
      if (lift * 2 > (Math.abs(i * 2 - count) / count) * 4) continue
    }
    const cut = phase === 'cracked' && vary > 0.35 ? 8 : phase === 'hit' && vary > 0.62 ? 4 : 0
    const rise = Math.max(4, height - cut),
      cap = y - rise
    tile(x - 4, y - 2, 16, 8, '#37263166')
    tile(x - 6, cap - 2, 13, rise + 5, ink)
    tile(x - 5, cap - 1, 11, rise + 2, dark)
    if (moon) {
      // Dress the existing circuit and keep its damage and gate openings.
      // Offset successive courses so they read as a continuous parapet.
      for(let j=0;j<rise;j+=4){
        const start=cap+j
        tile(x-5,start,10,3,mid)
        tile(x-5,start,10,1,top)
        tile(x-5+(j%8?5:0),start,1,3,dark)
      }
      tile(x-6,cap-2,12,4,dark)
      tile(x-5,cap-2,11,2,top)
      if(!cut&&i%2){
        tile(x-3,cap-7,7,6,ink)
        tile(x-2,cap-6,5,5,mid)
        tile(x-2,cap-6,5,2,top)
      }
    } else if (age && !bone) {
      for (let j = 0; j < rise; j += 5) {
        tile(x - 5, cap + j, 10, 4, mid)
        if (!steel) tile(x - 4 + ((i + j / 5) % 2) * 4, cap + j, 1, 4, dark)
      }
      tile(x - 6, cap - 2, 12, 4, mid)
      tile(x - 5, cap - 2, 10, 2, top)
      if (steel) {
        tile(x - 5, cap + 3, 11, rise - 3, dark)
        tile(x - 4, cap + 4, 8, rise - 5, mid)
        tile(x - 3, cap + 5, 2, 2, top)
        if (!cut) for (let j = 0; j < 4; j++) tile(x + j - 2, y - 3 - j, 2, 1, bright)
        tile(x - 6, cap, 12, 1, bright)
      } else if (rune) {
        tile(x - 6, cap + 1, 12, 2, bright)
        tile(x - 5, cap + 4, 10, 2, dark)
        if (!cut) {
          gem(x, cap + 9, 5, dark)
          gem(x, cap + 9, 3, bright)
        }
      } else if (i % 2 && !cut) {
        tile(x - 3, cap - 6, 7, 5, ink)
        tile(x - 2, cap - 5, 5, 4, mid)
        tile(x - 2, cap - 5, 5, 2, bright)
      }
    } else {
      tile(x - 4, cap - 1, 8, rise + 2, vary < 0.4 ? mid : dark)
      tile(x - 3, cap, 2, rise - 1, top)
      tile(x - 3, cap - 2, 6, 2, bright)
      gem(x, cap - 2, bone ? 7 : 4, ink)
      gem(x, cap - 2, bone ? 6 : 3, bright)
      tile(x - 5, cap + 4, 11, 2, ink)
      tile(x - 5, cap + 4, 11, 1, mid)
      if (bone) tile(x - 5, y - 3, 11, 2, ink)
    }
    if (edge.gate) {
      tile(x - 6, cap + 1, 12, 3, ink)
      tile(x - 6, cap + 1, 12, 1, bright)
      if (i % 2 === 0) tile(x - 2, cap + 4, 4, 4, mid)
    }
    if (cut) {
      tile(x, cap + 1, 2, 4, ink)
      tile(x - 1, cap + 4, 2, 2, ink)
      tile(x - 2, cap + 6, 2, 2, dark)
    }
  }
  if (!broken && phase !== 'scaffold') {
    if (edge.gate) {
      const c = ally ? '#8fffc1' : '#ff8b55'
      // The green chevrons indicate the friendly crossing even at rest.
      if (ally) {
        for (const side of [-1, 1])
          for (const sign of [-1, 1]) {
            const a = portal(edge, side, 37),
              b = portal(edge, side, 26)
            for (let i = 0; i < 2; i++)
              line(
                g,
                { x: (a.x - edge.x) / 2, y: ((a.y - edge.y) * TILT) / 2 },
                {
                  x: (b.x - edge.x + sign * edge.dx * 12) / 2,
                  y: ((b.y - edge.y + sign * edge.dy * 12) * TILT) / 2,
                },
                i ? 2 : 4,
                i ? c : ink,
              )
          }
      } else {
        const y = -height - 5
        tile(-4, y - 5, 9, 9, ink)
        tile(-3, y - 4, 7, 7, c)
        tile(-1, y - 2, 3, 4, ink)
        tile(-6, y, 13, 8, ink)
        tile(-5, y + 1, 11, 6, c)
        tile(-1, y + 2, 3, 4, ink)
      }
    }
    for (const d of edge.gate ? [0.055, 0.945] : [0]) {
      const { x, y } = along(d),
        h = height + (edge.gate ? 7 : 2)
      tile(x - 7, y - h - 2, 15, h + 5, ink)
      tile(x - 6, y - h, 13, h + 1, mid)
      tile(x + 3, y - h, 4, h + 1, dark)
      tile(x - 8, y - h - 4, 17, 6, ink)
      tile(x - 7, y - h - 3, 15, 3, top)
      tile(x - 5, y - h - 3, 11, 1, accent)
      tile(x - 4, y - h + 2, 9, h - 3, dark)
      tile(x - 3, y - h + 2, 7, h - 5, mid)
      gem(x, y - h + 6, 3, top)
      if(moon){
        const roof=moon===2?'#1c76d7':'#694296'
        for(let j=0;j<11;j++){
          const r=9-Math.floor(j*.9)
          tile(x-r-1,y-h-5-j,r*2+3,1,ink)
          tile(x-r,y-h-5-j,r*2+1,1,j%4===0?accent:roof)
          tile(x-r+1,y-h-5-j,1,1,top)
        }
        gem(x,y-h-16,2,accent)
      }
      if (rune) {
        gem(x, y - h - 7, 7, ink)
        gem(x, y - h - 7, 5, accent)
      }
      if (bone) for (const a of [-5, 5]) gem(x + a, y - h - 6, 6, accent)
      if (steel) {
        tile(x - 6, y - h - 6, 13, 4, ink)
        tile(x - 4, y - h - 5, 9, 2, accent)
      }
      if (edge.gate && !moon) {
        if (banner) {
          tile(x - 1, y - h - 22, 3, 18, ink)
          tile(x, y - h - 21, 1, 17, '#daab56')
          tile(x - 1, y - h - 23, 3, 3, '#ffdf87')
          playerPennant(g, x + 2, y - h - 19, banner.dye.seat, 16, 10, 0, banner.shared, banner.design)
        } else {
          tile(x, y - h - 16, 1, 14, ink)
          tile(x + 1, y - h - 16, 11, 7, ink)
          tile(x + 1, y - h - 15, 10, 5, colors[s])
          tile(x + 1, y - h - 15, 8, 1, lights[s])
        }
        tile(x - 5, y - h + 1, 11, 3, ally ? '#7dffc4' : '#ff9854')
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
  private slides = new Map<Section, { tick: number; position: number }>()
  private opening(e: Section, side: Side, f: Frame, reduced: boolean) {
    const hero = f.heroes[side]
    const near =
      (hero.hp > 0 && flatDistance(e, hero) < 87 ** 2) ||
      f.armies[side].some((u) => u.hp && (!u.kind || !TYPES[u.kind].air) && flatDistance(e, u) < 78 ** 2)
    const target = near ? 3 : 0
    const old = this.slides.get(e)
    const delta = old ? f.tick - old.tick : Infinity
    if (!old || delta < 0 || delta >= 15 || reduced) {
      this.slides.set(e, { tick: f.tick, position: target })
      return target
    }
    old.tick = f.tick
    old.position += clamp(target - old.position, -delta / 4, delta / 3)
    return Math.round(old.position)
  }
  update(
    v: BasinView | undefined,
    me: Side,
    ox: number,
    oy: number,
    z: number,
    w: number,
    h: number,
    f?: Frame,
    reduced = false,
  ) {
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
    const draw = (p: Structure, e: Section, condition: Condition, index: number) => {
      const x = ox + e.x * z,
        y = oy + e.y * TILT * z,
        range = (e.len * 0.5 + 62) * z
      if (x < -range || x > w + range || y < -range || y > h + range) return
      const t = v!.teams[p.owner],
        ally = p.owner === me && e.gate
      const moon=v?.starAge?.network?.towns.some(a=>a.role!=='seat'&&v.frontier?.towns[a.id]?.site===p.site)
        ?v.starAge.era:undefined
      const lift =
        ally && condition !== 'gap' && condition !== 'scaffold'
          ? moon ? 3 : f
            ? this.opening(e, me, f, reduced)
            : 3
          : 0
      const age = moon??t.era
      const family = t.phase&&!moon ? t.primary : null
      const banner = kingdomBanner(v!.journey,postSeat(v!,index))
      // Storm and frost also have blue glints. Keep those off yellow and red towers.
      const legend = p.owner === 0 && banner?.dye.seat !== 1 ? t.legend?.id : undefined
      const key = [p.site, p.owner, e.index, e.b.x-e.a.x, e.b.y-e.a.y, age, family, legend, ally, lift, condition,
        banner?.dye.seat, banner?.shared,moon].join('/') + (e.gate ? flagKey(banner?.design) : '')
      let tex = this.art.get(key)
      if (!tex) {
        tex = bake(e, age, family, p.owner, ally, lift, condition, legend, banner, moon)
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
        for (const [index,p] of v.buildings.entries()) {
          if (p.vacant || p.span === undefined || (p.kind === 'gate') !== (pass === 1)) continue
          // Network villages use these exact spans, with the same wards
          // and damage pass as the capital inside their body-depth layer.
          if (v.starAge?.forts&&p.districtRepair)continue
          const e = edgeOf(p)!
          const condition = state(p)
          if (
            !p.span &&
            p.progress < 1 &&
            !v.buildings.some((a) => !a.vacant && a.span && a.site === p.site && a.owner === p.owner)
          ) {
            for (const edge of layout(p.site, p.owner)!.edges) draw(p, edge, condition, index)
          } else draw(p, e, condition, index)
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
  g.fillRect(MID.x - BANK, 0, 2 * BANK, FIELD.height)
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
