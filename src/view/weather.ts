import { Container, Sprite, Texture } from 'pixi.js'
import { clamp, FIELD, TILT, type Frame, type Side } from '../game/model'
import { visibility } from '../game/vision'
import type { BasinView, EventName, WorldEvent } from '../game/content'
import { localEncounter } from '../game/calendar'
import { PHASE_SECONDS } from '../game/campaignTime'
import { canvas, type Brush } from './art'

const light: Record<EventName, [number, number, string]> = {
  blood: [0x69031d, 0.48, '#ff866a'],
  orcs: [0x4b1a14, 0.29, '#ffbc6a'],
  migration: [0x723008, 0.28, '#ffb765'],
  invasion: [0x171350, 0.52, '#79ffff'],
  freeze: [0x5078b2, 0.32, '#b9faff'],
  storm: [0x141d4c, 0.51, '#a6d3ff'],
  eruption: [0x5b1405, 0.43, '#ff9f60'],
  boss: [0x400e60, 0.43, '#efa7ff'],
  giants: [0x480f19, 0.37, '#ffad43'],
  nest: [0x252040, 0.27, '#cea8fa'],
  wolves: [0, 0, '#ecd5fc'],
  bandits: [0, 0, '#ecd5fc'],
  merchant: [0, 0, '#ffe68a'],
}
export const dusk = (e?: WorldEvent | null) => {
  if (e?.name === 'giants') {
    const a = depth(e)
    return 0xff0000 | (Math.round(255 - 68 * a) << 8) | Math.round(255 - 103 * a)
  }
  const level = e?.name === 'blood' ? depth(e) : 0
  return 0xff0000 | (Math.round(255 - 152 * level) << 8) | Math.round(255 - 43 * level)
}
export const omen = (e: WorldEvent) => light[e.name][2]
const depth = (e: WorldEvent) =>
  e.active ? Math.min(1, e.left / 2) : clamp(1 - e.left / Math.max(1, e.warning), 0, 1)

function texture(g: Brush) {
  const t = Texture.from(g.canvas)
  t.source.scaleMode = 'nearest'
  return t
}
function lantern() {
  const g = canvas(50, 50)
  const glow = g.createRadialGradient(25, 25, 0, 25, 25, 25)
  glow.addColorStop(0, '#fffbbb')
  glow.addColorStop(0.19, '#ffb741b0')
  glow.addColorStop(0.6, '#ff79262e')
  glow.addColorStop(1, '#ff802300')
  g.fillStyle = glow
  g.fillRect(0, 0, 50, 50)
  g.fillStyle = '#ffe272'
  g.fillRect(24, 23, 2, 4)
  return texture(g)
}
function wings() {
  const g = canvas(58, 38)
  g.fillStyle = '#180a20'
  for (let i = 0; i < 2; i++) {
    g.save()
    if (i) {
      g.translate(58, 0)
      g.scale(-1, 1)
    }
    for (const [x, y, w, h] of [
      [1, 5, 6, 1],
      [4, 6, 9, 2],
      [7, 8, 11, 3],
      [11, 11, 10, 5],
      [13, 13, 10, 5],
      [16, 16, 10, 4],
      [20, 18, 9, 4],
      [17, 20, 9, 3],
      [13, 22, 9, 2],
      [18, 21, 6, 5],
      [21, 26, 4, 2],
      [24, 25, 2, 5],
      [27, 6, 2, 21],
      [26, 9, 3, 4],
      [25, 8, 1, 3],
      [26, 16, 3, 9],
    ])
      g.fillRect(x, y, w, h)
    g.restore()
  }
  g.fillRect(28, 26, 2, 6)
  g.fillRect(29, 31, 3, 3)
  g.fillRect(31, 33, 2, 3)
  g.fillRect(29, 35, 3, 1)
  return texture(g)
}

// Hang an omen over the threatened town itself. This layer sits behind
// banners and units, so the moonlight never recolors friend or foe.
function redMoon(){
  const g=canvas(64,64)
  const glow=g.createRadialGradient(32,32,10,32,32,32)
  glow.addColorStop(0,'#ff7040ed')
  glow.addColorStop(1,'#ff283b00')
  g.fillStyle=glow
  g.fillRect(0,0,64,64)
  for(let y=-16;y<=16;y++)for(let x=-16;x<=16;x++){
    const d=x*x+y*y
    if(d>256)continue
    g.fillStyle=d>224?'#ffde8e':d>193?'#ff813f':(x-5)**2+(y+5)**2<156?'#fa4735':'#b51b37'
    g.fillRect(x+32,y+32,1,1)
  }
  for(const [x,y,w] of [[25,26,4],[30,23,3],[39,31,4],[33,34,2],[21,36,3]]){
    g.fillStyle='#d33133'
    g.fillRect(x,y,w,w-1)
    g.fillStyle='#ff7242'
    g.fillRect(x,y+w-1,w,1)
  }
  for(const [x,y,w] of [[8,33,17],[35,27,22],[26,42,26]]){
    g.fillStyle='#391b32'
    g.fillRect(x,y,w,2);g.fillRect(x+4,y-2,w/2,2)
    g.fillStyle='#842443'
    g.fillRect(x+3,y-1,w-5,1)
  }
  return texture(g)
}

// Draw this layer below every combatant and all warning geometry. Only
// the scenery is graded, so the two team palettes never change.
export class Weather extends Container {
  private daylight = new Sprite(Texture.WHITE)
  private shade = new Sprite(Texture.WHITE)
  private lit?: Texture
  private shadeBird?: Texture
  private moon?: Texture
  private pool: Sprite[] = []
  constructor() {
    super()
    this.addChild(this.daylight, this.shade)
  }
  paint(f: Frame, x: number, y: number, z: number, w: number, h: number, quiet: boolean, side?: Side) {
    const b = f.basin,
      e = b?.event
    this.visible = !!b
    if (!b) return
    // The day cycle is shared. Keep these grades below both armies and
    // let an active regional event take over the scene lighting.
    const stage = b.stage
    const eventLight = e && !localEncounter(e.name) ? depth(e) : 0
    const campaign=b.journey?.memory
    const previous = campaign ? (stage+3)%4 : Math.max(0, stage - 1)
    const day = [0xffa34f, 0x85eaff, 0xec611e, 0x182a6b]
    const alpha = [0.114, 0.025, 0.185, 0.32]
    const elapsed=campaign ? f.tick/60 % PHASE_SECONDS : f.tick/60 - [0, 60, 240, 480][stage]
    const fade = quiet || (!stage && (!campaign || f.tick < PHASE_SECONDS*60)) ? 1 : clamp(elapsed / (campaign ? 8 : 2.8), 0, 1)
    const tint = (shift: number) =>
      Math.round(((day[previous] >> shift) & 255) * (1 - fade) + ((day[stage] >> shift) & 255) * fade)
    this.daylight.tint = (tint(16) << 16) | (tint(8) << 8) | tint(0)
    this.daylight.width = w
    this.daylight.height = h
    this.daylight.alpha = (alpha[previous] * (1 - fade) + alpha[stage] * fade) * (1 - eventLight)
    this.shade.visible = eventLight > 0
    if (!e || localEncounter(e.name)) {
      for (const sprite of this.pool) sprite.visible = false
      return
    }
    const [color, amount] = light[e.name],
      level = depth(e)
    this.shade.tint = color
    this.shade.alpha = level * amount
    this.shade.width = w
    this.shade.height = h
    let count = 0
    const place = (tex: Texture, px: number, py: number, size: number, a: number, r = 0) => {
      if (px < -size || py < -size || px > w + size || py > h + size) return
      let sprite = this.pool[count]
      if (!sprite) {
        sprite = new Sprite(tex)
        sprite.anchor.set(0.5)
        this.pool.push(sprite)
        this.addChild(sprite)
      }
      sprite.texture = tex
      sprite.position.set(Math.round(px), Math.round(py))
      sprite.scale.set(size / tex.width)
      sprite.rotation = r
      sprite.alpha = a
      sprite.visible = true
      count++
    }
    if (b.journey?.afterlife?.moon){
      const p=e.points[0],rise=quiet?1:level
      // Leave the town name and the central warning above the flag clear.
      place(this.moon??=redMoon(),x+(p.x+256)*z,y+(p.y*TILT-146-36*rise)*z,178*z,level)
    }
    if (e.name === 'migration') {
      const bird = (this.shadeBird ??= wings())
      if (!e.active && !quiet) {
        const a = (e.warning - e.left) / Math.max(1, e.warning)
        place(
          bird,
          w * (a * 1.56 - 0.27),
          h * (e.route ? 0.84 - 0.67 * a : 0.2 + 0.53 * a),
          268 * z,
          0.41,
          e.route ? 1.18 : 1.95,
        )
      }
      for (const m of b.creatures)
        if (m.kind === 'drake') {
          place(bird, x + (m.x + 32) * z, y + (m.y * TILT + 28) * z, 150 * z, 0.49, m.dir + Math.PI / 2)
        }
    }
    if (e.name === 'blood' || e.name === 'invasion' || e.name === 'storm' || e.name === 'boss') {
      const lamp = (this.lit ??= lantern())
      const a = level * (quiet ? 1 : 0.94 + 0.06 * Math.cos(f.tick / 11))
      for (const v of b.sites) {
        if (side !== undefined && visibility(f, side, v) !== 2) continue
        place(lamp, x + (v.x - 34) * z, y + v.y * TILT * z, 132 * z, a)
        place(lamp, x + (v.x + 33) * z, y + (v.y * TILT + 8) * z, 99 * z, a)
      }
      for (const p of b.buildings)
        if (p.hp && p.span === undefined && p.kind !== 'wall' && !p.down)
          place(lamp, x + (p.x + 33) * z, y + (p.y * TILT + 10) * z, 110 * z, a)
    }
    for (let j = count; j < this.pool.length; j++) this.pool[j].visible = false
  }
}

// Original 28-pixel event portraits. A static indicator in the world
// panel remains visible while a player looks away from an outbreak.
export function portrait(el: HTMLCanvasElement, e: WorldEvent) {
  const g = el.getContext('2d')!,
    k = e.name
  if (el.dataset.name === k) return
  el.dataset.name = k
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const accent = omen(e)
  rect(0, 0, 28, 28, '#0d162c')
  for (let i = 1; i < 26; i++) rect((i * 13 + 3) % 28, (i * 7 + Math.floor(i / 5)) % 28, 1, 1, '#6b5477')
  if (k === 'blood') {
    for (let y = -11; y <= 11; y++)
      for (let x = -11; x <= 11; x++) {
        const d = x * x + y * y
        if (d <= 121)
          rect(
            x + 14,
            y + 13,
            1,
            1,
            d > 108
              ? '#ffce87'
              : d > 90
                ? '#ff6f49'
                : (x - 5) ** 2 + (y + 5) ** 2 < 82
                  ? '#ec382d'
                  : '#ac1730',
          )
      }
    for (const [x, y, w, h] of [
      [7, 9, 4, 3],
      [9, 8, 3, 1],
      [14, 6, 2, 2],
      [12, 14, 5, 3],
      [17, 15, 2, 4],
      [9, 18, 3, 2],
      [20, 11, 2, 3],
    ])
      rect(x, y, w, h, '#941332')
    for (const [x, y] of [
      [2, 19],
      [5, 14],
      [22, 18],
      [25, 12],
      [17, 22],
    ]) {
      for (let j = 0; j < 4; j++) rect(x - j, y + 2 * j, 1 + 2 * j, 2, '#17162a')
      rect(x, y + 6, 1, 11, '#17162a')
    }
    rect(0, 26, 28, 2, '#17162a')
  } else if (k === 'giants') {
    rect(4, 7, 20, 13, '#8b727f')
    rect(6, 4, 16, 10, '#635363')
    rect(8, 2, 12, 2, '#cfa89a')
    rect(8, 18, 12, 7, '#433049')
    rect(4, 12, 20, 6, '#301932')
    for (const x of [3, 21]) {
      rect(x, 3, 4, 9, '#ff771e')
      rect(x + 1, 1, 2, 8, '#ffd274')
    }
    for (const x of [6, 16]) {
      rect(x, 13, 6, 3, '#ff6333')
      rect(x + 1, 14, 4, 2, '#ffed88')
    }
    rect(13, 5, 2, 21, '#ff7838')
    rect(12, 8, 4, 3, '#fff3b3')
  } else if (k === 'orcs' || k === 'bandits') {
    rect(3, 4, 22, 2, '#a46d42')
    rect(5, 3, 2, 23, '#ffe695')
    rect(8, 6, 15, 15, '#b12e23')
    rect(8, 21, 11, 2, '#7c231d')
    rect(10, 9, 11, 7, '#eecca1')
    rect(12, 15, 7, 4, '#eecca1')
    rect(11, 12, 3, 2, '#46212a')
    rect(17, 12, 3, 2, '#46212a')
    rect(15, 16, 1, 3, '#46212a')
  } else if (k === 'invasion') {
    rect(12, 14, 5, 12, '#23869b')
    rect(14, 14, 1, 12, accent)
    rect(9, 5, 10, 5, '#8e69db')
    rect(11, 4, 6, 4, accent)
    rect(4, 9, 20, 6, '#8273ca')
    rect(1, 11, 26, 2, '#def9ff')
    for (let x = 5; x < 25; x += 4) rect(x, 13, 2, 2, accent)
  } else if (k === 'migration' || k === 'eruption') {
    for (const [x, y, w, h] of [
      [4, 4, 3, 6],
      [6, 6, 4, 6],
      [10, 11, 10, 3],
      [7, 10, 9, 6],
      [10, 15, 14, 5],
      [8, 19, 6, 5],
      [17, 13, 4, 3],
      [19, 19, 2, 4],
      [10, 8, 5, 3],
      [16, 5, 3, 6],
    ])
      rect(x, y, w, h, accent)
    rect(13, 13, 4, 2, '#3c1531')
    rect(21, 16, 2, 1, '#3c1531')
    rect(11, 6, 2, 3, '#fff5b9')
    if (k === 'eruption') {
      rect(0, 17, 28, 11, '#211829')
      rect(7, 14, 13, 3, '#e4552c')
      rect(14, 17, 2, 7, '#ffd680')
    }
  } else if (k === 'storm' || k === 'freeze') {
    for (let i = 0; i < 10; i++) rect(16 - i, 4 + i, 5, 3, accent)
    for (let i = 0; i < 10; i++) rect(16 - i, 13 + i, 3, 3, '#f0fafa')
    if (k === 'freeze') rect(3, 13, 21, 2, '#fffff1')
  } else {
    for (let i = 0; i < 9; i++) rect(5 + i, 13 - i, 18 - 2 * i, 2 + 2 * i, accent)
    rect(9, 11, 10, 7, '#311d4c')
    rect(13, 12, 2, 5, '#ffeec2')
  }
}

// The ring is placed in world space at the true occupation radius. Its
// four sections show the same shared progress to approaching armies.
function beacon(g: Brush, e: WorldEvent, i: number, time: number) {
  const p=e.points[i], progress=e.hold![i], color=omen(e)
  g.save()
  g.translate(Math.round(p.x),Math.round(p.y*TILT))
  g.save()
  g.scale(1,TILT)
  g.beginPath()
  g.arc(0,0,108,0,Math.PI*2)
  g.fillStyle=color+'26'
  g.fill()
  g.lineWidth=8
  g.strokeStyle='#101632'
  g.stroke()
  g.lineWidth=3
  g.strokeStyle=color
  g.stroke()
  if(progress>0) {
    g.beginPath()
    g.arc(0,0,108,-Math.PI/2,(progress*2-.5)*Math.PI)
    g.strokeStyle='#fbffdf'
    g.lineWidth=6
    g.stroke()
  }
  for(let j=0;j<12;j++){
    const active = j<progress*12
    g.fillStyle='#101632'
    g.fillRect(-5,-114,10,12)
    g.fillStyle=active ? '#fbffdf' : color
    g.fillRect(-3,-112,6,8)
    g.rotate(Math.PI/6)
  }
  g.restore()
  if(e.name==='storm') {
    const lift = Math.round(4*Math.sin(time*2))
    g.fillStyle='#182044'
    g.fillRect(-20,-9,40,14)
    g.fillRect(-13,-16,26,8)
    g.fillStyle=color
    g.fillRect(-16,-6,32,3)
    g.translate(0,-40+lift)
    for(let j=-4;j<=4;j++){
      const width=18-Math.abs(j)*4
      g.fillStyle='#183464'
      g.fillRect(-width-2,j*5-2,width*2+4,8)
      g.fillStyle=j<0?'#83d8ff':'#3974de'
      g.fillRect(-width,j*5,width*2,5)
      g.fillStyle='#eefaff'
      g.fillRect(-width,j*5,width,4)
    }
    for(let j=0;j<10;j++){
      const x=Math.round(29*Math.cos(time*1.8+j*3.8)), y=22-((j*11+time*32)%53)
      g.fillStyle=color
      g.fillRect(x,y,3,7)
    }
  } else if(e.name==='merchant'){
    // The cache at the center remains accessible after the visit.
    g.translate(0,-36)
    g.fillStyle='#472b21'
    for(const x of [-23,18])g.fillRect(x,-27,5,29)
    g.fillRect(-26,-37,52,10)
    g.fillRect(-30,-28,60,11)
    for(let j=0;j<7;j++){
      g.fillStyle=j%2?'#db6c34':'#ffe68a'
      g.fillRect(-28+j*8,-29,8,9)
      g.fillRect(-26+j*8,-21,5,5)
      g.fillRect(-21+j*6,-35,6,7)
    }
  }
  g.restore()
}

export function weatherMarks(g: Brush, f: Frame, e: WorldEvent, quiet: boolean, z: number) {
  const v = f.basin!
  const color = omen(e)
  const time = quiet ? 0 : f.tick / 60
  g.save()
  if (e.hold) for (let i=0;i<e.points.length;i++) beacon(g,e,i,time)
  if (!e.active || e.name === 'eruption' || (!e.hold && f.tick-(e.startedAt??0)<120))
    for (const p of e.points) {
      const x = p.x,
        y = p.y * TILT
      g.strokeStyle = color
      g.lineWidth = 3 / z
      g.setLineDash([12, 6])
      g.beginPath()
      const radius = e.name === 'eruption' ? 140 : e.name === 'blood' ? 142 : e.name === 'giants' ? 94 : 82
      g.ellipse(x, y, radius, radius * TILT, 0, 0, Math.PI * 2)
      g.stroke()
      g.setLineDash([])
      if (e.name === 'giants' && !e.active) {
        g.save()
        g.translate(x, y)
        g.scale(1, TILT)
        for (let i = 0; i < 9; i++) {
          g.rotate((2 * Math.PI) / 9)
          const r = radius * (quiet ? 0.87 : 0.3 + 0.7 * depth(e))
          g.beginPath()
          g.moveTo(0, 0)
          g.lineTo(r * 0.38, 6)
          g.lineTo(r * 0.51, -3)
          g.lineTo(r * 0.58, 7)
          g.lineTo(r, 4 * Math.sin(i * 2.4))
          g.strokeStyle = '#311928'
          g.lineWidth = 6
          g.stroke()
          g.lineWidth = 2
          g.strokeStyle = '#ff9b32'
          g.stroke()
        }
        g.restore()
      }
      if (e.name === 'eruption') {
        g.fillStyle = '#442034'
        g.fillRect(x - 15, y - 6, 30, 12)
        g.fillStyle = color
        g.fillRect(x - 12, y - 3, 24, 6)
        for (let j = 0; j < 4; j++) g.fillRect(x - 13 + j * 7, y - 13 - ((j * 3 + time * 11) % 11), 3, 6)
      }
      if (e.name === 'invasion') {
        g.fillStyle = '#61ffea49'
        g.fillRect(x - 24, y - 220, 48, 220)
        g.fillStyle = '#eafff9'
        g.fillRect(x - 1, y - 220, 2, 220)
      }
      if (e.name === 'blood') {
        for (let i = 0; i < 4; i++) {
          const u = x - 48 + i * 32,
            b = y + Math.cos(i * 6.7) * 13
          g.fillStyle = '#372338'
          g.fillRect(u - 5, b - 16, 10, 17)
          g.fillRect(u - 3, b - 19, 6, 4)
          g.fillStyle = color
          g.fillRect(u - 3, b - 13, 6, 2)
        }
      }
    }
  for (const m of v.creatures) {
    if (!m.hp) continue
    const x = Math.round(m.x),
      y = Math.round(m.y * TILT)
    if (v.journey?.afterlife?.moon)continue
    if (m.kind === 'chief') {
      // Each banner marks the chief whose fall scatters a raiding party.
      const sway = Math.round(2 * Math.sin(time * 6))
      g.fillStyle = '#361727'
      g.fillRect(x + 15, y - 53, 4, 52)
      g.fillStyle = '#fac465'
      g.fillRect(x + 16, y - 54, 2, 51)
      g.fillStyle = '#731b22'
      g.fillRect(x + 19, y - 49, 24, 18)
      g.fillStyle = '#d53b28'
      g.fillRect(x + 20, y - 47, 19, 14)
      g.fillRect(x + 39, y - 46 + sway, 8, 11)
      g.fillStyle = '#ffe2a0'
      g.fillRect(x + 24, y - 44, 10, 6)
      g.fillRect(x + 26, y - 39, 6, 3)
      g.fillStyle = '#511b2b'
      g.fillRect(x + 25, y - 42, 3, 2)
      g.fillRect(x + 30, y - 42, 3, 2)
    } else if (m.kind === 'saucer') {
      g.fillStyle = '#83fff24f'
      g.fillRect(x - 10, y - 24, 20, 22)
      g.fillStyle = '#c1feff'
      g.fillRect(x - 1, y - 19, 2, 19)
      g.fillStyle = '#44ffeda0'
      g.fillRect(x - 11, y - 2, 22, 3)
    } else if (m.kind === 'caller' || m.kind === 'colossus') {
      const giant = m.kind === 'colossus'
      g.fillStyle = giant ? '#ffb044' : '#aeff59'
      for (let i = 0; i < 4; i++) {
        const a = 1.9 * time + (i * Math.PI) / 2
        g.fillRect(
          x + Math.round(Math.cos(a) * (giant ? 58 : 29)) - 2,
          y + Math.round(Math.sin(a) * (giant ? 15 : 11)) - 2,
          4,
          4,
        )
        if (giant && !quiet) {
          const rise = (time * 55 + 29 * i) % 105
          g.fillRect(x + Math.sin(i * 5 + time) * 54, y - rise, 3, 6)
        }
      }
    }
  }
  // Falling ash, sleet and sparks use world coordinates. All are beneath
  // the genuine damage zones, and stop moving under reduced motion.
  if (['blood', 'giants', 'storm', 'eruption', 'invasion', 'freeze'].includes(e.name)) {
    const rain = e.name === 'storm'
    const delta = (rain ? 368 : e.name === 'freeze' ? 41 : -28) * time
    g.globalAlpha *= 0.6 * depth(e)
    g.fillStyle = color
    const width = FIELD.width + 380, height = Math.ceil(FIELD.height*TILT) + 240
    const total = Math.ceil(width*height/30000)
    for (let i = 0; i < total; i++) {
      const x = ((i * 157 + width * 32 + Math.round(71 * Math.sin(i * 3.8) + (rain ? -88 : 8) * time)) % width) - 190
      const y = ((i * 317 + height * 32 + Math.round(delta)) % height) - 120
      g.fillRect(x, y, 3, rain ? 9 : 3)
    }
  }
  for (const a of v.zones)
    if (a.owner === -1) {
      const x = a.tx,
        y = a.ty * TILT
      if (a.kind === 'fire') {
        g.fillStyle = '#ffbc41'
        for (let i = 0; i < 8; i++) {
          const px = x + Math.cos(i * 2.3) * a.radius * 0.65,
            py = y + Math.sin(i * 2.3) * a.radius * 0.47
          const life = quiet ? 6 : Math.floor((time * 19 + i * 4) % 14)
          g.fillRect(px, py - life, 5, 14 - life)
        }
      } else if ((e.name === 'storm' || e.name === 'eruption' || e.name === 'boss') && a.source === -1) {
        g.fillStyle = color
        const at = quiet ? 14 : Math.round((a.left / a.total) * 115)
        for (let i = 1; i < 6; i++) {
          const dx = e.name === 'eruption' ? i * 4 : (i % 2) * 6
          g.fillRect(x + at * 0.17 + dx - 4, y - at - i * 7, 7, 10)
        }
      }
    }
  g.restore()
}

export function watch(g: Brush, v: BasinView, e: WorldEvent, sx: number, sy: number) {
  g.save()
  const tone = omen(e)
  const marker = (x: number, y: number, r: number) => {
    x *= sx
    y *= sy
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.lineWidth = 6
    g.strokeStyle = '#24182b'
    g.stroke()
    g.lineWidth = 3
    g.strokeStyle = tone
    g.stroke()
  }
  if (v.journey?.afterlife?.moon) {
    // The active objective ring is drawn above the army in basinFX.
    if(!e.active)for(const p of e.points)marker(p.x,p.y,12)
    g.restore()
    return
  }
  if (!e.active || e.name === 'freeze' || e.hold)
    for (const p of e.points) marker(p.x, p.y, 12)
  if (e.active) {
    for (const m of v.creatures) {
      if (!m.hp || m.kind === 'guard') continue
      if (m.kind === 'colossus' || m.kind === 'caller') {
        const giant = m.kind === 'colossus'
        marker(m.x, m.y, giant ? 12 : 8)
        g.fillStyle = giant ? '#ffad43' : '#adff73'
        g.fillRect(m.x * sx - 3, m.y * sy - 4, 6, 8)
      } else if (['chief', 'overlord', 'drake', 'saucer'].includes(m.kind)) marker(m.x, m.y, 7)
      else if (m.kind === 'zombie' || m.kind === 'invader') {
        g.fillStyle = m.kind === 'zombie' ? '#b4ff70' : tone
        g.fillRect(m.x * sx - 3, m.y * sy - 3, 6, 6)
      }
    }
    for (const z of v.zones) if (z.owner === -1 && z.source === -1 && z.kind !== 'fire') marker(z.tx, z.ty, 9)
  }
  g.restore()
}
