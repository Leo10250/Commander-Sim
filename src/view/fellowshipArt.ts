import type { Companion } from '../game/fellowship'
import type { Frame, Vec } from '../game/model'
import { visibility } from '../game/vision'

type Brush = CanvasRenderingContext2D
type Project = (p: Vec) => Vec
const colors = { oath: '#60ffd4', volley: '#ffb749', storm: '#cd92ff' }
const paper = '#fffcd5', ink = '#201932'
const badges = {
  oath:   ['.#######.', '#+++++++#', '#++###++#', '#++###++#', '#+++++++#', '#++###++#', '.#++#++#.', '..#+++#..', '...###...'],
  volley: ['.....####', '.....#++#', '.....#++#', '....#+###', '...#+#...', '.##+#....', '.#+#.....', '.++##....', '.##......'],
  storm:  ['....####.', '...#++#..', '..#++#...', '.#++####.', '.##++++#.', '...#++#..', '..#++#...', '..#+#....', '..##.....'],
}

// Keep the gift visible through promotions. The metal rim and small
// chevrons identify veterans and captains without another line of text.
export function companionBadge(g: Brush, c: Companion, p: Vec, z: number, now: number, reduced: boolean) {
  const scale = Math.max(1, Math.round(z * 1.3))
  const metal = c.rank === 2 ? '#ffcc51' : '#95cafa'
  const flare = c.promoted ? Math.max(0, 1 - (now - c.promoted) / 90) : 0
  g.save()
  g.translate(Math.round(p.x + 15 * z), Math.round(p.y - z * 21))
  g.scale(scale, scale)
  const glow = colors[c.gift]
  if (flare && !reduced) {
    g.fillStyle = paper
    g.globalAlpha = flare
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, r = 8 + (1 - flare) * 21
      g.fillRect(Math.round(r * Math.cos(a)), Math.round(r * Math.sin(a)), 2, 2)
    }
    g.globalAlpha = 1
  }
  if (c.rank) {
    for (let i = 0; i < c.rank; i++) {
      const y = 5 + 3 * i + (reduced ? 0 : Math.round(flare ** 3 * 8))
      for (let x = -4; x <= 4; x++) {
        const at = y + Math.floor((4 - Math.abs(x)) / 2)
        g.fillStyle = ink
        g.fillRect(x, at, 1, 4)
        g.fillStyle = flare > .55 ? paper : metal
        g.fillRect(x, at + 1, 1, 2)
      }
    }
    for (let y = 0; y < 11; y++) {
      const w = Math.min(y + 3, 13 - y, 6)
      g.fillStyle = ink
      g.fillRect(-w - 1, y - 6, w * 2 + 3, 3)
    }
    for (let y = 0; y < 11; y++) {
      const w = Math.min(y + 3, 13 - y, 6)
      g.fillStyle = flare > .55 ? paper : metal
      g.fillRect(-w, y - 5, w * 2 + 1, 1)
    }
  }
  const rows = badges[c.gift]
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y].length; x++) {
    const px = rows[y][x]
    if (px === '.') continue
    g.fillStyle = px === '#' ? ink : y < 3 ? paper : glow
    g.fillRect(x - 4, y - 4, 1, 1)
  }
  g.restore()
}

// A small cross stays where a comrade fell. Its ring counts down to the
// reunion, then the same mark rises from their new position in the party.
function recovery(g: Brush, p: Vec, z: number, c: Companion, now: number, reduced: boolean) {
  const age = c.returned === undefined ? Infinity : now - c.returned
  if (!c.down && age >= 90) return
  const t = c.down || reduced ? 0 : age / 90
  g.save()
  g.translate(Math.round(p.x), Math.round(p.y + (c.down ? -9 : 9 - 22 * t) * z))
  const size = Math.max(.8, Math.min(1.55, z))
  g.scale(size, size)
  g.globalAlpha = Math.min(1, 2 * (1 - t))
  const light = c.down ? '#ff9374' : colors.oath
  if (c.down) {
    g.fillStyle = ink
    g.beginPath()
    g.arc(0, 0, 8, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(0, 0, 7, -Math.PI / 2, Math.PI * (1.5 - 2 * Math.max(0, c.down - now) / 600))
    g.strokeStyle = light
    g.lineWidth = 2
    g.stroke()
  }
  g.fillStyle = ink
  g.fillRect(-3, -5, 6, 10)
  g.fillRect(-5, -3, 10, 6)
  g.fillStyle = light
  g.fillRect(-2, -4, 4, 8)
  g.fillRect(-4, -2, 8, 4)
  g.restore()
}

function line(g: Brush, glow: string, width: number) {
  for (const [size, color] of [[6, glow + '66'], [3.3, glow], [1.3, paper]] as const) {
    g.strokeStyle = color
    g.lineWidth = width * size
    g.stroke()
  }
}

export function companionCast(g: Brush, c: Companion, screen: Project, z: number, now: number, reduced: boolean) {
  if (!c.cast) return
  const age = now - c.cast.at
  if (age < 0 || age > 45) return
  const light = colors[c.gift]
  const origin = screen(c.cast.from)
  let start = { x: origin.x, y: origin.y - 16 * z }
  for (const target of c.cast.targets) {
    const dst = screen(target)
    const x = dst.x, y = dst.y - 12 * z
    const t = reduced ? .8 : age / 45
    const dx = x - start.x, dy = y - start.y
    g.save()
    g.globalAlpha = reduced ? .6 : Math.min(1, (1 - t) * 2)
    if (c.gift === 'oath') {
      g.translate(Math.round(x), Math.round(y - (10 + 26 * t) * z))
      g.scale(Math.max(1, z), Math.max(1, z))
      for (const i of [1, 0]) {
        g.fillStyle = i ? '#12515d' : light
        g.fillRect(-2 - i, -6 - i, 4 + 2 * i, 12 + 2 * i)
        g.fillRect(-6 - i, -2 - i, 12 + 2 * i, 4 + 2 * i)
      }
      g.fillStyle = paper
      g.fillRect(-1, -5, 2, 10)
      g.fillRect(-5, -1, 10, 2)
    } else if (c.gift === 'volley') {
      // The fan launches from the archer and arcs down into the formation.
      const q = Math.min(1, t * 2.5)
      const head = (p: number) => [start.x + dx * p, start.y + dy * p - 4 * z * 64 * p * (1 - p)] as const
      const [ax, ay] = head(q), [bx, by] = head(q - .04)
      g.beginPath()
      for (let i = 0; i <= 12; i++) {
        const xy = head(Math.max(0, q - .04 * (12 - i)))
        if (i) g.lineTo(...xy)
        else g.moveTo(...xy)
      }
      g.globalAlpha *= Math.min(1, 1.6 - t * 1.6)
      line(g, light, z)
      g.translate(ax, ay)
      g.rotate(Math.atan2(ay - by, ax - bx))
      g.scale(z, z)
      g.fillStyle = ink
      g.fillRect(-14, -2, 16, 4)
      g.fillStyle = paper
      g.fillRect(-13, -1, 15, 2)
      for (let i = 0; i < 5; i++) g.fillRect(3 - i, -i, 1, 1 + 2 * i)
    } else {
      const count = Math.max(3, Math.ceil(Math.hypot(dx, dy) / (12 * z)))
      g.beginPath()
      g.moveTo(start.x, start.y)
      for (let i = 1; i < count; i++) {
        const tilt = Math.sin(i * 28 + Math.floor(t * 4)) * .05
        g.lineTo(Math.round(start.x + dx * i / count - dy * tilt), Math.round(start.y + dy * i / count + dx * tilt))
      }
      g.lineTo(x, y)
      line(g, light, z)
      start = { x, y }
    }
    g.restore()
  }
}

export function fellowshipArt(g: Brush, f: Frame, screen: Project, z: number, reduced: boolean) {
  for (const c of f.basin?.frontier?.fellowship ?? []) {
    const u = f.heroes[0].slot === c.index ? f.heroes[0] : f.armies[0][c.index]
    if (!u || (!u.hp && (!c.down || visibility(f, 0, u) !== 2))) continue
    const p = screen(u)
    const pad = 425 * z
    if (p.x < -pad || p.y < -pad || p.x > innerWidth + pad || p.y > innerHeight + pad) continue
    if (z > .68) recovery(g, p, z, c, f.tick, reduced)
    if (!u.hp) continue
    companionCast(g, c, screen, z, f.tick, reduced)
    if (z > .68) companionBadge(g, c, p, z, f.tick, reduced)
  }
}
