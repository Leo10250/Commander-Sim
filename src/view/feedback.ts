import { CAMPS, TILT, dist2, isStrike, type Frame, type Side, type Vec } from '../game/model'
import type { Kind } from '../game/content'
import { online } from '../game/map'
import { settlementRank } from '../game/kingdom'
import { lights, oval, rect, type Brush } from './art'
import { worldTarget } from './targetMarks'
import { Ascension } from './ascension'
import { WildDepartures } from './wildDepartures'
import { guidance, danger } from './guidance'
import { t, zh } from '../i18n'
import { siteName } from './insight'

// Keep the anvil and hammer in the same coordinates as armory() in cityKit.
function forgeHammer(g: Brush, tick: number, accent: string) {
  const phase = tick % 86 / 86
  const strike = phase < .7 ? 1 - phase / .7 : Math.min(1, (phase - .7) * 6)
  g.save()
  g.translate(-32, -11)
  g.rotate((strike * strike - 1) * 1.48)
  rect(g, ink, -2, -2, 16, 4)
  rect(g, '#dd9758', -1, -1, 13, 2)
  rect(g, ink, 8, -6, 8, 11)
  rect(g, '#79a4bf', 9, -5, 6, 9)
  rect(g, '#e8fdff', 9, -5, 2, 8)
  rect(g, gold, 8, -2, 8, 3)
  g.restore()
  oval(g, ink, -32, -11, 3, 3)
  oval(g, '#eba636', -32, -11, 2, 2)
  const t = ((phase + .14) % 1) * 4
  if (t >= 1) return
  for (let i = 0; i < 9; i++) {
    const r = (13 + i % 4 * 4) * t
    rect(g, i % 2 ? accent : '#fff9a6', -20 + r * Math.cos(i * .4), -7 - r * Math.sin(i * .4) + 4 * t * t, 2, 2)
  }
}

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
  private ascension = new Ascension()
  private departures = new WildDepartures()
  private bursts: (Vec & { at: number; title: string; troops?: number[] })[] = []
  private seen = new Set<Kind>()
  private trainees: { slot: number; kind: Kind; at: number }[] = []
  private ascended = -1
  private issue?: { tick: number; tier: number; gained: boolean }
  private firstTick = 0
  private aimingUntil = -1
  accept(f: Frame, prev: Frame | undefined, s: Side) {
    this.ascension.accept(f, prev)
    this.departures.accept(f, prev, s)
    if (!f.basin) return
    const resumed = !prev?.basin || prev.round !== f.round || f.tick - prev.tick > 90 || f.tick < prev.tick
    if (resumed) {
      this.seen.clear()
      this.trainees = []
      this.firstTick = f.tick
      this.aimingUntil = -1
      this.ascended = -1
      this.issue = undefined
      this.bursts = []
    } else {
      this.bursts = this.bursts.filter(b => f.tick - b.at < 112)
      const { buildings, teams } = f.basin
      const { completion, supply, muster } = teams[s]
      const tier = teams[s].gear ?? 0, old = prev!.basin!.teams[s].gear ?? 0
      if (tier !== old) this.issue = { tick: f.tick, tier, gained: tier > old }
      for (const [i, site] of f.basin.sites.entries()) {
        const prior = prev!.basin!.sites[i]
        if (site.owner !== s || prior?.owner !== s || settlementRank(site) <= settlementRank(prior)) continue
        this.bursts.push({ x: site.x, y: site.y, title: '↑ ' + siteName(f.basin, i), at: f.tick })
      }
      if (completion && completion.at > prev!.tick) {
        const post = buildings.find(p => p.owner === s && p.kind === completion.kind &&
          p.site === completion.site && p.span === completion.span && !p.vacant && p.hp)
        if (post) this.bursts.push({ x: post.x, y: post.y, title: '✦ ' + t(post.kind), at: f.tick })
      }
      // Confirm a delivery before lighting the actual new bodies. A transferred
      // commander can return a live slot to the ranks without adding a recruit.
      let sent = (supply.at > prev!.tick ? supply.sent : 0) +
        (muster && muster.at > prev!.tick ? muster.sent : 0)
      if (sent) {
        const posts = buildings.filter(p => p.owner === s && !p.vacant && online(p))
        const yard = posts.find(p => p.kind === 'yard')
        const waves = new Map<Vec, number[]>()
        f.armies[s].forEach((u, i) => {
          if (!sent || !u.hp || prev!.armies[s][i]?.hp || prev!.heroes[s].slot === i || this.departures.lit(i)) return
          const door = posts.find(p => p.kind === 'training' && dist2(u, p) < 104 ** 2)
          const source = door ?? (dist2(u, CAMPS[s]) < 210 ** 2 ? yard ?? CAMPS[s] :
            [...waves.keys()].find(p => dist2(u, p) < 155 ** 2) ?? { x: u.x, y: u.y })
          if (!waves.has(source)) waves.set(source, [])
          waves.get(source)!.push(i)
          sent--
        })
        for (const [p, troops] of waves)
          this.bursts.push({ x: p.x, y: p.y, at: f.tick, title: '+' + troops.length, troops })
      }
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
    this.ascension.draw(g, f, scale, quiet)
    this.departures.draw(g, f, s, quiet)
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
    for (const b of this.bursts) {
      const age = (f.tick - b.at) / 112
      if (age >= 1 || age < 0) continue
      const color = b.troops ? '#84ffcd' : gold
      const lift = quiet ? 0 : Math.min(1, age * 2.6)
      g.save()
      g.globalAlpha = Math.min(1, (1 - age) * 4)
      worldTarget(g, b, scale, 39, f.tick, quiet, color)
      if (!quiet && !nearDanger && lift < 1) {
        for (let i = 0; i < 12; i++) {
          const angle = i * tau / 12
          const dx = (28 + lift * 26) * Math.cos(angle)
          const dy = (13 + lift * 15) * Math.sin(angle) - (i % 3 + 1) * 27 * lift
          rect(g, color, b.x + dx, b.y * TILT + dy, 4, 10 * (1 - lift))
        }
      }
      if (b.troops && age < 0.66)
        for (const slot of b.troops) {
          const u = f.armies[s][slot]
          if (u?.hp) ring(u, 11, color)
        }
      g.translate(b.x, b.y * TILT - 79 - lift * 27)
      g.scale(1 / scale, 1 / scale)
      g.font = '900 17px Barlow,"Microsoft YaHei",sans-serif'
      g.textAlign = 'center'
      g.strokeStyle = ink
      g.fillStyle = color
      g.lineWidth = 5
      g.strokeText(b.title, 0, 0)
      g.fillText(b.title, 0, 0)
      g.restore()
    }
    // A wave of reflected light follows the newly issued equipment, even
    // when the player and the field army are far from the completed forge.
    if (this.issue && f.tick - this.issue.tick < 145) {
      const { tick, tier, gained } = this.issue
      const age = f.tick - tick
      const color = !gained ? '#ffae82' : tier === 2 ? gold : '#adf8ff'
      if (gained && !quiet && !nearDanger && age <= 83) {
        f.armies[s].forEach((u, i) => {
          if (!u.hp || dist2(h, u) > 830 ** 2) return
          const t = (age - ((i * 13) % 55)) / 28
          if (t < 0 || t > 1) return
          const r = Math.round(Math.sin(t * Math.PI) * 6)
          const x = u.x + 7 * (Math.cos(u.dir) < 0 ? 1 : -1), y = u.y * TILT - 6 - t * 19
          rect(g, color, x - r, y, r * 2, 2)
          rect(g, color, x, y - r, 2, 2 * r)
          rect(g, '#fff', x - 1, y - 1, 3, 3)
        })
      }
      if (h.hp) {
        const text = !gained
          ? tier ? (zh ? '锻炉停工 · 退回钢铁装备' : 'Forge offline · Back to steel') : (zh ? '锻炉停工 · 恢复基础装备' : 'Forge offline · Basic gear')
          : tier === 2 ? (zh ? '全军换装 · 精良' : 'Masterwork issued') : (zh ? '全军换装 · 钢铁' : 'Steel issued')
        g.save()
        g.translate(h.x, h.y * TILT - 48)
        g.scale(1 / scale, 1 / scale)
        g.globalAlpha = Math.min(1, (145 - age) / 30)
        g.textAlign = 'center'
        g.font = '900 17px Barlow,"Microsoft YaHei",sans-serif'
        g.fillStyle = color
        g.strokeStyle = ink
        g.lineWidth = 5
        const y = -19 - (quiet ? 0 : Math.min(15, age / 3))
        g.strokeText(text, 0, y)
        g.fillText(text, 0, y)
        g.restore()
      }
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
        if (!this.bursts.some(b => dist2(b, site) < 1)) worldTarget(g, site, scale, 47, f.tick, quiet)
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
      if (!quiet && (p.kind === 'smith' || p.kind === 'training')) {
        const family = view.teams[p.owner].primary
        const accent = family === 'arcane' ? '#7efffb' : family === 'savage' ? '#ff754d' : '#ffbd54'
        g.save()
        g.translate(p.x, p.y * TILT)
        g.scale(1.53, 1.53)
        const tick = f.tick + Math.round(p.x)
        if (p.kind === 'smith') forgeHammer(g, tick, accent)
        else {
          // Treads, summoning motes or flying embers inside the training gate.
          for (let i = 0; i < 7; i++) {
            const phase = (tick + i * 11) % 77 / 77
            if (family === 'arcane') {
              const a = phase * tau
              rect(g, '#ccfffd', Math.cos(a) * 8, -13 + Math.sin(a) * 10, 2, 2)
            } else if (family === 'industry')
              rect(g, i % 2 ? '#b09a90' : accent, -9, -3 + phase * 9, 19, 1)
            else if (family === 'savage')
              rect(g, i % 2 ? accent : '#ffde7e', Math.cos(i * 4.4) * 7, -4 - phase * 11, 1, 2)
          }
        }
        g.restore()
      }
      if (p.kind === 'foundry' || p.kind === 'factory')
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
      if (p.kind === 'range') {
        const x = p.x + ((time * 40) % 38) - 14
        rect(g, '#674030', x, p.y * TILT - 13, 12, 3)
        rect(g, '#fff3ca', x + 11, p.y * TILT - 14, 3, 5)
      }
    }
  }
}
