import { clamp, dist2, FIELD, TILT, type Fighter, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'

const ink = '#161328'
export const deathColor = '#ff9c84'
export const deathLabel = () => say('Last death', '上次阵亡')

// The same two-pixel skull appears on the map and on the bearing pointer.
function skull(g: CanvasRenderingContext2D) {
  g.fillStyle = ink
  g.fillRect(-8, -10, 16, 20)
  g.fillRect(-10, -8, 20, 14)
  g.fillStyle = deathColor
  g.fillRect(-6, -8, 12, 16)
  g.fillRect(-8, -6, 16, 10)
  g.fillStyle = '#fff4dc'
  g.fillRect(-6, -6, 12, 9)
  g.fillRect(-4, 3, 8, 4)
  g.fillStyle = ink
  g.fillRect(-5, -2, 4, 4)
  g.fillRect(1, -2, 4, 4)
  g.fillRect(-1, 2, 2, 2)
  g.fillRect(-3, 6, 2, 2)
  g.fillRect(1, 6, 2, 2)
}

export function mapDeathPin(g: CanvasRenderingContext2D, f: Frame, s: Side, scale = 1) {
  const hero = f.heroes[s], death = hero.lastDeath
  if (!death) return
  const keep = f.basin?.frontier?.towns.find(t => t.royalCamp && visibility(f,s,t))
  const sx = g.canvas.width / scale / FIELD.width, sy = g.canvas.height / scale / FIELD.height
  const point = (p: Vec) => ({ x: p.x * sx, y: p.y * sy })
  return deathPin(g, death.x * sx, death.y * sy, point(hero), keep && point(keep), scale)
}

// Keep both the captain and the keep legible after a siege. A short
// stem still points back to the exact spot.
export function deathPin(g: CanvasRenderingContext2D, x: number, y: number, player: Vec, keep?: Vec, scale = 1) {
  const width = g.canvas.width / scale, height = g.canvas.height / scale
  const sx = Math.round(clamp(x, 10, width - 10))
  const sy = Math.round(clamp(y, 10, height - 10))
  const nearKeep = keep && Math.abs(keep.x - sx) < 22 && Math.abs(keep.y - sy) < 30
  const overlaps = (px: number, py: number) =>
    (Math.abs(player.x - px) < 21 && Math.abs(player.y - py) < 23) ||
    (keep && Math.abs(keep.x - px) < 22 && Math.abs(keep.y - py) < 30)
  let px = sx, py = sy
  g.save()
  if (overlaps(px, py)) {
    const gap = nearKeep ? 34 : 24
    for (const [dx, dy] of [[0, -gap], [0, gap], [gap, 0], [-gap, 0]]) {
      if (sx + dx < 10 || sx + dx > width - 10 || sy + dy < 10 || sy + dy > height - 10) continue
      if (overlaps(sx + dx, sy + dy)) continue
      px += dx
      py += dy
      break
    }
    g.fillStyle = ink
    g.fillRect(sx - 2, sy - 2, px - sx || 4, py - sy || 4)
    g.fillStyle = deathColor
    g.fillRect(sx - 1, sy - 1, px - sx || 2, py - sy || 2)
  }
  g.translate(px, py)
  skull(g)
  g.restore()
  return { x: px, y: py }
}

export function deathMark(
  g: CanvasRenderingContext2D, hero: Fighter, ox: number, oy: number, z: number,
  width: number, height: number, masks?: readonly DOMRectReadOnly[], planning = false, partner?: Vec,
) {
  const site = hero.lastDeath
  if (!site || !hero.hp) return
  const x = ox + site.x * z, y = oy + site.y * z * TILT
  const dx = (site.x - hero.x) * z, dy = (site.y - hero.y) * z * TILT
  const distance = Math.ceil(Math.sqrt(dist2(site, hero)) / 10)
  g.save()
  g.font = '800 14px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const title = deathLabel()
  const label = title + ' · ' + distance
  const half = Math.ceil(g.measureText(label).width / 2) + 7
  const blocked = (px: number, py: number) =>
    (partner && Math.abs(px - partner.x) < half + 66 && Math.abs(py - partner.y) < 80) ||
    masks?.some(r => px > r.left - half - 6 && px < r.right + half + 6 && py > r.top - 42 && py < r.bottom + 42)
  const visible = x >= half && x <= width - half && y >= 62 && y <= height - 14 && !blocked(x, y - 16)
  if (visible || planning) {
    g.translate(Math.round(x), Math.round(y) - 16)
    g.fillStyle = ink
    g.fillRect(-4, 9, 8, 5)
    g.fillRect(-2, 14, 4, 3)
    g.fillStyle = deathColor
    g.fillRect(-2, 10, 4, 4)
  } else {
    // Project from the hero, even when the camera is pinned at a world edge.
    const hx = x - dx, hy = y - dy
    const length = Math.max(1, Math.hypot(dx, dy))
    const edgeX = dx > 0 ? width - half - 12 : half + 12
    const edgeY = dy > 0 ? height - 75 : 80
    let t = clamp(Math.min(1, dx ? (edgeX - hx) / dx : 1, dy ? (edgeY - hy) / dy : 1), 0, 1)
    while (length * t > 90 && blocked(hx + dx * t, hy + dy * t)) t -= 10 / length
    g.translate(Math.round(clamp(hx + dx * t, half, width - half)), Math.round(clamp(hy + dy * t, 40, height - 40)))
    g.save()
    g.rotate(Math.atan2(dy, dx))
    g.beginPath()
    g.moveTo(24, 0)
    g.lineTo(13, -7)
    g.lineTo(13, 7)
    g.closePath()
    g.strokeStyle = ink
    g.lineWidth = 4
    g.lineJoin = 'round'
    g.stroke()
    g.fillStyle = deathColor
    g.fill()
    g.restore()
  }
  skull(g)
  if (!planning) {
    const top = visible || dy > 0 ? -37 : 15
    const text = visible ? title : label
    const pad = visible ? Math.ceil(g.measureText(title).width / 2) + 7 : half
    g.fillStyle = ink
    g.fillRect(-pad, top, pad * 2, 22)
    g.fillStyle = deathColor
    g.fillText(text, 0, top + 11)
  }
  g.restore()
}
