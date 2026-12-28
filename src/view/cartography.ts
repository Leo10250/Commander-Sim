import { type BasinView, type Destination, type Site } from '../game/content'
import { type MissionPreview } from '../game/mission'
import { BANK, FROST, PIERS, fortification, producer } from '../game/map'
import {
  CAMPS,
  FIELD,
  MID,
  SIDES,
  TILT,
  clamp,
  dist2,
  foe,
  type Frame,
  type Side,
  type Vec,
} from '../game/model'
import { edgeOf, solid } from '../game/rampart'
import { type RouteChoice } from '../game/routes'
import { t } from '../i18n'
import { fieldName } from './expedition'
import { say } from './insight'
import { illustration } from './scenery'
import { LAND_SCALE, apron, terrain } from './terrain'
import { sectors } from './territory'

const ink = '#091829',
  gold = '#ffdb72',
  cyan = '#75fff0'
const paint = (s: number) => (s === -1 ? '#f4e2b8' : s === 0 ? '#70caff' : '#ff897a')
// A sentry can lock an otherwise quiet flag. Reserve hatching for a
// claim in progress, an enemy assault, or troops contesting the sentry.
const disputed = (p: Site) => p.progress > 0 || (p.contested && (!p.guarded || !!p.inside?.some(Boolean)))
export type MapPoint = Vec & { site: number; post: number; camp?: Side }

// Arrow navigation and pointer snapping use the same list. Always re-resolve
// the resulting point against the host's actual destination before dispatch.
export function mapPoints(v: BasinView, me: Side): MapPoint[] {
  const flags = v.sites.map((p, site) => ({ x: p.x, y: p.y, site, post: -1 }))
  const camps = SIDES.map((camp) => ({ ...CAMPS[camp], site: -1, post: -1, camp }))
  const posts = v.buildings.flatMap((p, post) =>
    p.hp && !p.vacant && p.kind !== 'wall' ? [{ x: p.x, y: p.y, site: -1, post }] : [],
  )
  const priority = (p: MapPoint) => {
    const b = v.buildings[p.post]
    return (
      (b.owner === me ? 4 : 0) +
      (b.kind === 'yard' ? 0 : producer(b.kind) ? 1 : fortification(b.kind) ? 3 : 2)
    )
  }
  posts.sort((a, b) => priority(a) - priority(b) || a.post - b.post)
  const piers = PIERS.map(p => ({ ...p, site: -1, post: -1 }))
  return [...flags, ...camps, ...posts, ...piers]
}

export function nearestPoint(points: MapPoint[], point: Vec) {
  return points.reduce((best, p, i) => (dist2(p, point) < dist2(points[best], point) ? i : best), 0)
}

export function targetLabel(v: BasinView, me: Side, q: Destination) {
  if (q.mission === 'return') return say('Your fighter', '你的角色')
  if (q.site >= 0) return fieldName(v, q.site)
  if (q.post >= 0) {
    const b = v.buildings[q.post]
    if (b) return (b.owner === me ? say('Our ', '我方') : say('Enemy ', '敌方')) + t(b.kind)
  }
  for (const s of SIDES)
    if (dist2(CAMPS[s], q) < 1) return s === me ? say('Our camp', '我方主营') : say('Enemy camp', '敌方主营')
  for (const s of SIDES)
    if (dist2(PIERS[s], q) < 1) return s === 0 ? say('West pier', '西岸码头') : say('East pier', '东岸码头')
  return say('Hold ground', '驻守地点') + ' ' + Math.round(q.x) + ', ' + Math.round(q.y)
}

type Box = { x: number; y: number; w: number; h: number }
type Stamp = Parameters<typeof illustration>[0]

export class CampaignMap {
  private icons = new Map<string, HTMLCanvasElement>()
  private g: CanvasRenderingContext2D
  private labels: Box[] = []
  private w = 0
  private h = 0
  private key = 0
  constructor(
    private el: HTMLCanvasElement,
    private me: Side,
  ) {
    this.g = el.getContext('2d')!
  }
  locate(e: MouseEvent, f: Frame) {
    const r = this.el.getBoundingClientRect()
    const at = {
      x: clamp((e.clientX - r.x) / r.width, 0, 1) * FIELD.width,
      y: clamp((e.clientY - r.y) / r.height, 0, 1) * FIELD.height,
    }
    const points = mapPoints(f.basin!, this.me)
    const hit = points[nearestPoint(points, at)]
    if (dist2(hit, at) < clamp((18 * FIELD.width) / r.width, 32, 92) ** 2) return { x: hit.x, y: hit.y }
    return at
  }
  private icon(kind: Stamp, s: number, era: number) {
    const key = kind + '/' + s + '/' + era
    let icon = this.icons.get(key)
    if (!icon) {
      icon = illustration(kind, s, era)
      this.icons.set(key, icon)
    }
    return icon
  }
  private xy(p: Vec) {
    return { x: Math.round((p.x * this.w) / FIELD.width), y: Math.round((p.y * this.h) / FIELD.height) }
  }
  private path(points: readonly Vec[]) {
    this.g.beginPath()
    for (const p of points) {
      const { x, y } = this.xy(p)
      this.g.lineTo(x, y)
    }
  }
  private line(points: readonly Vec[], color: string, selected = true) {
    if (points.length < 2) return
    const g = this.g
    g.save()
    this.path(points)
    g.strokeStyle = ink
    g.globalAlpha = selected ? 0.85 : 0.54
    g.lineWidth = selected ? 5 : 3
    g.stroke()
    g.globalAlpha = selected ? 1 : 0.84
    g.setLineDash(selected ? [9, 4] : [5, 5])
    g.strokeStyle = color
    g.lineWidth = selected ? 3 : 2
    g.stroke()
    g.restore()
  }
  private marker(p: Vec, c: string, n: number, diamond = false) {
    const g = this.g,
      { x, y } = this.xy(p)
    g.save()
    g.translate(x, y)
    if (diamond) g.rotate(Math.PI / 4)
    g.fillStyle = ink
    g.fillRect(-n - 1, -n - 1, 2 * n + 2, 2 * n + 2)
    g.fillStyle = c
    g.fillRect(-n, -n, 2 * n, 2 * n)
    g.restore()
  }
  private label(p: Vec, name: string, color: string, offset: number, force = false) {
    const g = this.g,
      { x, y } = this.xy(p),
      w = Math.ceil(g.measureText(name).width) + 10,
      h = 20
    const x0 = clamp(Math.round(x - w / 2), 2, this.w - w - 2)
    for (const y0 of [y + offset, y - offset - h, y + offset + h + 2, y - offset - 2 * h - 2]) {
      if (y0 < 1 || y0 + h >= this.h) continue
      if (
        !force &&
        this.labels.some(
          (r) => r.x < x0 + w + 2 && r.x + r.w > x0 - 2 && r.y < y0 + h + 2 && r.y + r.h > y0 - 2,
        )
      )
        continue
      this.labels.push({ x: x0, y: y0, w, h })
      g.fillStyle = '#0c1a29ef'
      g.fillRect(x0, y0, w, h)
      g.fillStyle = color
      g.fillRect(x0, y0, 3, h)
      g.fillText(name, x0 + Math.floor(w / 2) + 1, y0 + 10)
      break
    }
  }
  private ground(v: BasinView) {
    const g = this.g,
      pad = apron(false),
      k = LAND_SCALE
    g.drawImage(
      terrain(false),
      pad.x / k,
      pad.y / k,
      FIELD.width / k,
      (FIELD.height * TILT) / k,
      0,
      0,
      this.w,
      this.h,
    )
    g.fillStyle = '#182c3d32'
    g.fillRect(0, 0, this.w, this.h)
    for (const { site, outline } of sectors(v.sites)) {
      const a = v.sites[site],
        hot = disputed(a)
      const c = paint(a.owner)
      this.path(outline)
      g.closePath()
      if (a.owner >= 0) {
        g.fillStyle = c + '48'
        g.fill()
      }
      if (hot) {
        g.save()
        g.clip()
        g.strokeStyle = '#ffed9480'
        g.lineWidth = 3
        g.beginPath()
        for (let i = -this.h; i < this.w; i += 12) {
          g.moveTo(i, 0)
          g.lineTo(i + this.h, this.h)
        }
        g.stroke()
        g.restore()
        // restore() does not restore the current path. Stroke only this
        // sector's boundary, never all the hatch lines outside its clip.
        this.path(outline)
        g.closePath()
      }
      g.lineWidth = hot ? 3 : 1.5
      g.strokeStyle = hot ? gold : a.owner < 0 ? '#183b4280' : c
      g.setLineDash(hot ? [5, 4] : a.owner < 0 ? [4, 5] : [])
      g.stroke()
    }
    g.setLineDash([])
    if (v.freeze) {
      const a = this.xy({ x: MID.x - BANK, y: FROST - 64 }),
        b = this.xy({ x: MID.x + BANK, y: FROST + 64 })
      g.fillStyle = '#def8ff'
      g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y)
      g.strokeStyle = '#5ebcdf'
      g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y)
    }
    for (const p of v.buildings) {
      const wall = edgeOf(p)
      if (!wall || !solid(p)) continue
      this.path([wall.a, wall.b])
      g.lineWidth = 5
      g.strokeStyle = ink
      g.stroke()
      g.lineWidth = 3
      g.strokeStyle = wall.gate ? gold : paint(p.owner)
      g.stroke()
    }
  }
  // Match the deck and pilings in the key. A second diamond makes a
  // pier indistinguishable from a yard in a monochrome view.
  private pier(p: Vec) {
    const { x, y } = this.xy(p)
    const g = this.g
    for (const pad of [1, 0]) {
      g.fillStyle = pad ? ink : cyan
      g.fillRect(x - 8 - pad, y - 5 - pad, 16 + 2 * pad, 4 + 2 * pad)
      for (const dx of [-6, 3]) g.fillRect(x + dx - pad, y - 1 - pad, 3 + 2 * pad, 7 + 2 * pad)
    }
  }
  // A forked pennant for home, a point for the opponent. Ownership is
  // legible with the two army hues desaturated, including a red guest.
  private flag({ x, y }: Vec, ours: boolean) {
    const g = this.g
    g.save()
    g.translate(x + 7, y - 10)
    g.beginPath()
    g.moveTo(0, 4)
    g.lineTo(0, -10)
    if (ours) {
      g.lineTo(12, -10)
      g.lineTo(8, -6)
      g.lineTo(12, -2)
    } else g.lineTo(12, -6)
    g.lineTo(0, -2)
    g.lineWidth = 2
    g.strokeStyle = ink
    g.stroke()
    g.fillStyle = paint(ours ? this.me : foe(this.me))
    g.fill()
    g.restore()
  }
  private dangers(v: BasinView) {
    const g = this.g
    for (const z of v.zones) {
      if (z.kind === 'arrow' || z.kind === 'shot' || z.kind === 'ward' || z.owner === this.me) continue
      const a = this.xy({ x: z.tx, y: z.ty })
      g.beginPath()
      g.arc(a.x, a.y, Math.max(4, (z.radius * this.w) / FIELD.width), 0, Math.PI * 2)
      g.fillStyle = '#fb75495c'
      g.fill()
      g.strokeStyle = '#ffd785'
      g.lineWidth = 1
      g.stroke()
    }
    for (const m of v.creatures) {
      if (!m.hp || m.kind === 'guard') continue
      const a = this.xy(m)
      g.fillStyle = '#431944'
      g.fillRect(a.x - 2, a.y - 2, 5, 5)
      g.fillStyle = '#ff9aea'
      g.fillRect(a.x - 1, a.y - 1, 3, 3)
    }
    for (const p of v.event?.points ?? []) {
      const { x, y } = this.xy(p)
      g.beginPath()
      g.arc(x, y, clamp(this.w * 0.033, 14, 45), 0, Math.PI * 2)
      g.strokeStyle = ink
      g.lineWidth = 4
      g.stroke()
      g.strokeStyle = v.event?.active ? '#ff8a72' : gold
      g.setLineDash([5, 4])
      g.lineWidth = 2
      g.stroke()
      g.setLineDash([])
      this.marker(p, gold, 6, true)
      g.fillStyle = ink
      g.fillText('!', x, y)
    }
  }
  draw(f: Frame, p: MissionPreview, r: RouteChoice, stale: boolean) {
    const w = this.el.clientWidth,
      h = this.el.clientHeight
    if (!w || !h) return
    const g = this.g,
      v = f.basin!,
      s = this.me,
      dpr = Math.min(2, window.devicePixelRatio || 1)
    if (this.w !== w || this.h !== h || this.key !== dpr) {
      this.w = w
      this.h = h
      this.key = dpr
      this.el.width = Math.ceil(w * dpr)
      this.el.height = Math.ceil(h * dpr)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.imageSmoothingEnabled = false
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = '800 14px Barlow, "Microsoft YaHei", sans-serif'
      g.lineJoin = 'round'
    }
    this.labels = []
    this.ground(v)
    const k = clamp(Math.round(w / 21), 24, 58)
    for (const i of SIDES) {
      const a = this.xy(CAMPS[i])
      g.drawImage(this.icon('capital', i, v.teams[i].era), a.x - k * 0.7, a.y - k * 0.9, k * 1.4, k * 1.5)
      for (const u of f.armies[i]) {
        if (!u.hp) continue
        const a = this.xy(u),
          size = u.group && i === s ? 4 : 3
        g.fillStyle = ink
        g.fillRect(a.x - 2, a.y - 2, size + 1, size + 1)
        g.fillStyle = paint(i)
        g.fillRect(a.x - 1, a.y - 1, size - 1, size - 1)
      }
    }
    for (const b of v.buildings) {
      if (b.vacant || b.kind === 'wall' || b.kind === 'gate') continue
      const a = this.xy(b),
        n = clamp(k * 0.5, 13, 29)
      if (!b.hp) this.marker(b, '#a69989', 3)
      else {
        g.drawImage(
          this.icon(b.progress < 1 ? 'scaffold' : b.kind, b.owner, v.teams[b.owner].era),
          a.x - n / 2,
          a.y - n * 0.74,
          n,
          n,
        )
        this.marker(b, b.down > 0 ? '#ffdc6b' : paint(b.owner), b.kind === 'yard' ? 5 : 3, b.kind === 'yard')
      }
    }
    for (const b of v.sites) {
      const a = this.xy(b)
      g.drawImage(
        this.icon(
          b.name === 'wagon' && b.spent ? 'releasedWagon' : b.name,
          b.owner,
          b.owner === -1 ? 0 : v.teams[b.owner].era,
        ),
        a.x - k / 2,
        a.y - k * 0.78,
        k,
        k * 1.1,
      )
      this.marker(b, paint(b.owner), 4, b.owner < 0)
      if (b.owner >= 0) this.flag(a, b.owner === s)
    }
    for (const l of v.loot) this.marker(l, '#ffc564', 3, true)
    this.dangers(v)
    const q = p.goal,
      boat = p.route === 'ferry',
      a = this.xy(q)
    const team = v.teams[s]
    for (const [j, d] of team.squads.entries())
      if (d) {
        const c = this.xy(d.center)
        this.marker(d.center, paint(s), 9)
        g.fillStyle = ink
        g.fillText(String(j + 1), c.x, c.y)
      }
    if (!stale && p.units.length) {
      this.line(r.walk.points, gold, !boat)
      if (r.ferry && p.passage) {
        this.line(
          [...r.ferry.gather.points, PIERS[p.passage.pier], r.ferry.landing, ...r.ferry.onward.points],
          cyan,
          boat,
        )
      }
      this.marker(p.origin, boat ? cyan : gold, 4)
    }
    for (const pier of PIERS) this.pier(pier)
    for (const i of [foe(s), s]) {
      const b = f.heroes[i]
      if (!b.hp) continue
      this.marker(b, paint(i), 8, true)
      this.marker(b, i === s ? '#ffffb5' : ink, 4, true)
    }
    g.beginPath()
    g.arc(a.x, a.y, Math.max(11, k * 0.44), 0, Math.PI * 2)
    g.lineWidth = 6
    g.strokeStyle = ink
    g.stroke()
    g.lineWidth = 3
    g.strokeStyle = stale ? '#ff907c' : boat ? cyan : gold
    g.stroke()
    this.label(q, targetLabel(v, s, q), g.strokeStyle as string, Math.ceil(k * 0.5) + 2, true)
    // A producer can be only one house away from a flag. Give the
    // selection ring priority over the secondary location captions.
    const margin = Math.max(11, k * 0.44) + 3
    this.labels.push({ x: a.x - margin, y: a.y - margin, w: 2 * margin, h: 2 * margin })
    for (const i of SIDES) {
      if (dist2(q, CAMPS[i]) < 1) continue
      this.label(
        CAMPS[i],
        i === s ? say('Our camp', '我方主营') : say('Enemy camp', '敌方主营'),
        paint(i),
        Math.round(k * 0.62),
      )
    }
    for (const [i, b] of v.sites.entries()) {
      if (q.site === i || (w < 700 && i > 5 && !disputed(b))) continue
      this.label(
        b,
        w >= 830 ? fieldName(v, i) : t(b.name),
        disputed(b) ? gold : paint(b.owner),
        Math.round(k * 0.36),
      )
    }
    for (const b of v.buildings)
      if (b.kind === 'yard' && b.hp && q.post !== v.buildings.indexOf(b))
        this.label(b, t(b.kind), paint(b.owner), 12)
  }
}
