import { CAMPS, TILT, dist2, isStrike, type Frame, type Side, type Vec } from '../game/model'
import type { Kind } from '../game/content'
import { online } from '../game/map'
import { lights, colors, rect, type Brush } from './art'
import { guidance, danger } from './guidance'
import { t } from '../i18n'

const gold = '#ffdf78',
  ink = '#0b152c'
const tau = Math.PI * 2

export function weaponFocus(f:Frame,s:Side) {
  const h=f.heroes[s]
  return h.act==='windup'||isStrike(h.act)||!!h.guide?.target||f.releases.some(e=>
    e.side===s || dist2(e,h)<290**2 || (e.endX-h.x)**2+(e.endY-h.y)**2<170**2)
}

/** Detect equipment hand-offs by comparing real, living slots. Never infer a
 * unit from an era or play celebrations for units already present on join. */
export class Feedback {
  private seen = new Set<Kind>()
  private trainees: { slot: number; kind: Kind; at: number }[] = []
  private ascended = -1
  private firstTick = 0
  private aimingUntil = -1
  accept(f: Frame, prev: Frame | undefined, s: Side) {
    if (!f.basin) return
    const resumed = !prev?.basin || prev.round !== f.round || f.tick - prev.tick > 90 || f.tick < prev.tick
    if (resumed) {
      this.seen.clear()
      this.trainees = []
      this.firstTick = f.tick
      this.aimingUntil = -1
      this.ascended = -1
    }
    // Avoid two yellow direction pointers in a single shot. A short hold
    // prevents the route flickering between successive combat commands.
    if (weaponFocus(f,s)) this.aimingUntil=f.tick+24
    if (!resumed && f.basin.teams[s].era > prev!.basin!.teams[s].era) this.ascended = f.tick
    f.armies[s].forEach((u, i) => {
      if (!u.hp || !u.kind || this.seen.has(u.kind)) return
      this.seen.add(u.kind)
      const old = prev?.armies[s][i]
      if (resumed || !old?.hp || old.kind === u.kind) return
      if (this.trainees.length >= 3) this.trainees.shift()
      this.trainees.push({ slot: i, kind: u.kind, at: f.tick })
    })
  }
  draw(g: Brush, f: Frame, s: Side, scale: number, quiet: boolean) {
    const view = f.basin
    if (!view) return
    const h = f.heroes[s],
      nearDanger = danger(f, s)
    const time = quiet ? 0 : f.tick / 60
    const ring = (p: Vec, r: number, color: string) => {
      g.beginPath()
      g.ellipse(p.x, p.y * TILT, r, r * 0.59, 0, 0, tau)
      g.lineWidth = 2 / scale
      g.strokeStyle = color
      g.stroke()
    }
    const dust = (p: Vec, y: number, c: string, amount = 4) => {
      if (quiet || nearDanger) return
      for (let i = 0; i < amount; i++) {
        const t = (time * 1.48 + i * 0.27) % 1
        const x = p.x + Math.sin(i * 17 + time * 3) * (13 + t * 10)
        g.globalAlpha = (1 - t) * 0.89
        rect(g, c, x, p.y * TILT + y - t * 22, 4, 4)
      }
      g.globalAlpha = 1
    }
    const marker = guidance.marker
    if (marker && h.hp && !nearDanger && f.tick>=this.aimingUntil) {
      const dx = marker.x - h.x,
        dy = (marker.y - h.y) * TILT,
        d = Math.hypot(dx, dy)
      if (d * scale > 72) {
        const r = Math.min(114, d * scale - 37) + (quiet ? 0 : Math.sin(time * 5) * 4)
        g.save()
        g.translate(h.x, h.y * TILT)
        g.scale(1 / scale, 1 / scale)
        g.rotate(Math.atan2(dy, dx))
        g.translate(r, 0)
        g.beginPath()
        for (const [x, y] of [
          [13, 0],
          [-5, 10],
          [-2, 4],
          [-12, 4],
          [-12, -4],
          [-2, -4],
          [-5, -10],
        ])
          g.lineTo(x, y)
        g.closePath()
        g.fillStyle = gold
        g.fill()
        g.strokeStyle = ink
        g.lineWidth = 2
        g.stroke()
        g.restore()
      }
    }
    const promoted = this.ascended >= 0 && f.tick - this.ascended < 122
    if (promoted && !nearDanger && h.hp) {
      ring(h, 19 + (quiet ? 0 : 8 * Math.sin((Math.PI * (f.tick - this.ascended)) / 122)), gold)
      dust(h, -21, gold, 5)
      dust(CAMPS[s], -85, gold, 7)
    }
    if (!nearDanger)
      for (const q of this.trainees) {
        const unit = f.armies[s][q.slot],
          age = f.tick - q.at
        if (age >= 127 || !unit?.hp || unit.kind !== q.kind) continue
        ring(unit, 14, lights[s])
        dust(unit, -12, '#edfff8')
        if (dist2(unit, h) > 58 ** 2 && q.kind === 'archer') {
          g.save()
          g.translate(unit.x, unit.y * TILT)
          g.scale(1 / scale, 1 / scale)
          g.font = '800 13px Barlow,"Microsoft YaHei",sans-serif'
          g.textAlign = 'center'
          g.strokeStyle = ink
          g.lineWidth = 4
          g.fillStyle = '#e0ffbc'
          const label = '+ ' + t(q.kind)
          g.strokeText(label, 0, -33)
          g.fillText(label, 0, -33)
          g.restore()
        }
      }
    for (const site of view.sites) {
      if (site.owner === -1) continue
      const rising = site.raisedAt && site.raisedAt > this.firstTick && f.tick - site.raisedAt < 95
      if (rising || (promoted && site.owner === s)) {
        ring(site, 48, gold)
        dust(site, -44, gold, 7)
      }
    }
    // Bound ambient work to visible, nearby services. Never draw a phantom gun.
    for (const p of view.buildings) {
      if (p.vacant || dist2(h, p) > 820 ** 2 || p.kind === 'wall' || nearDanger) continue
      if (!p.hp || p.down > 0 || p.hp < p.max * 0.32) {
        dust(p, -24, '#71433d', 5)
        continue
      }
      if (p.progress < 1 || p.upgrade) {
        if (!p.stalled) dust(p, -5, '#fff2a5')
        continue
      }
      if (!online(p)) continue
      if (promoted && p.owner === s) dust(p, -48, gold)
      if (p.kind === 'smith' || p.kind === 'foundry' || p.kind === 'factory')
        dust({ x: p.x - 20, y: p.y }, -64, '#ffc465')
      if (p.kind === 'factory' || p.kind === 'foundry') {
        const x = p.x - 15,
          y = p.y * TILT - 12
        dust({ x: p.x - 20, y: p.y }, -74, '#bdc7cc', 3)
        for (let i = 0; i < 8; i++) {
          const a = time * 1.5 + (Math.PI * i) / 4
          rect(g, '#556785', x + Math.cos(a) * 9 - 2, y + Math.sin(a) * 9 - 2, 4, 4)
        }
        g.beginPath()
        g.arc(x, y, 7, 0, tau)
        g.strokeStyle = '#d4dbd9'
        g.lineWidth = 3
        g.stroke()
        rect(g, ink, x - 2, y - 2, 4, 4)
      }
      if (p.kind === 'observatory') {
        const base = p.y * TILT - 23
        for (let i = 0; i < 5; i++) {
          const a = i * 1.25 + time * 2
          rect(g, '#97ffec', p.x + Math.sin(a) * 13, base + Math.cos(a) * 3 - ((10 * time + i * 7) % 11), 3, 6)
        }
      }
      if (p.kind === 'sanctuary' || p.kind === 'mageTower')
        dust(p, p.kind === 'mageTower' ? -80 : -58, '#f8b9ff', 5)
      if (p.kind === 'warCamp' || p.kind === 'lodge') {
        for (let i = 0; i < 6; i++) {
          const x = p.x + 10 + i * 2,
            y = p.y * TILT + 6
          rect(g, '#ff8b31', x, y, 3, -12 - 6 * Math.sin(i + time * 8))
          rect(g, '#ffec69', x, y, 2, -7 - 3 * Math.sin(i + time * 9))
        }
        dust({ x: p.x + 15, y: p.y }, -8, '#ffcf69', 2)
      }
      if (p.kind === 'barracks') {
        for (let i = 0; i < 3; i++) {
          const x = p.x - 24 + i * 12,
            y = p.y * TILT + 10 + Math.round(2 * Math.sin(time * 5 + i))
          rect(g, ink, x, y - 10, 8, 11)
          rect(g, colors[p.owner], x + 1, y - 6, 6, 5)
          rect(g, '#f0c27d', x + 2, y - 9, 5, 3)
        }
      }
      if (p.kind === 'range') {
        const x = p.x + ((time * 40) % 38) - 14
        rect(g, '#674030', x, p.y * TILT - 13, 12, 3)
        rect(g, '#fff3ca', x + 11, p.y * TILT - 14, 3, 5)
      }
    }
  }
}
