import type { Zone } from '../game/content'
import { clamp, TILT } from '../game/model'
import { isLane } from '../game/skirmish'
import type { Brush } from './art'

const ink = '#38162b', coral = '#ff5039', gold = '#ffc15a', flash = '#fffbd4'
const r = 24
let disc: Path2D | undefined

// Work in a small pixel grid centered on the target. A tank hits its lane
// plus a disc at the tip, even when stopped less than one radius from home.
function footprint(length: number, round: boolean) {
  if (!length && disc) return disc
  const path = new Path2D()
  if (!round) {
    path.rect(-length, -r, length, 2*r)
    return path
  }
  path.moveTo(0, -r)
  for (const sign of [1, -1]) {
    if (sign < 0 && length >= r) {
      path.lineTo(-length, r)
      path.lineTo(-length, -r)
      break
    }
    for (let y = -r; y < r; y++) {
      const tip = Math.round(Math.sqrt(r*r - (y+.5)**2))
      const x = sign > 0 ? tip : -Math.max(length, tip)
      path.lineTo(x, sign*y)
      path.lineTo(x, sign*(y+1))
    }
  }
  path.closePath()
  if (!length) disc = path
  return path
}

function stripes(g: Brush, path: Path2D, length: number, pixel: number) {
  g.save()
  g.clip(path)
  g.beginPath()
  for (let x = -length-r; x < 3*r; x += 14*pixel) {
    g.moveTo(x,-r)
    g.lineTo(x-2*r,r)
  }
  g.strokeStyle = '#ff965736'
  g.lineWidth = 3*pixel
  g.stroke()
  g.restore()
}

// Keep the attack chevron inside the lane, away from the dodge marker.
function bearing(g: Brush, x: number, pixel: number, color: string) {
  g.save()
  g.translate(x,0)
  const size = Math.min(3*pixel, r/5)
  g.scale(size, size)
  for (const border of [1, 0]) {
    g.fillStyle = border ? ink : color
    for (let y = -3; y <= 3; y++)
      g.fillRect(-Math.abs(y)-border, y-.5-border, 2+2*border, 1+2*border)
  }
  g.restore()
}

export function simpleTell(g: Brush, z: Zone, allied: boolean, primary: boolean, scale: number, quiet: boolean) {
  if (z.radius <= 0) return
  const unit = z.radius/r
  const pixel = clamp(1/scale, .65, 2)/unit
  const length = isLane(z.kind) ? Math.hypot(z.tx-z.x, z.ty-z.y)/unit : 0
  const round = !length || z.kind === 'charge'
  const path = footprint(length, round)
  const live = z.kind === 'fire' || z.kind === 'trap'
  const hot = !live && z.left <= .3
  const age = z.total > 0 ? clamp(1-z.left/z.total, 0, 1) : 0
  g.save()
  g.scale(1, TILT)
  g.translate(z.tx, z.ty)
  if (length) g.rotate(Math.atan2(z.ty-z.y, z.tx-z.x))
  g.scale(unit, unit)

  // Silhouette alone separates the teams. Friendly ground stays transparent.
  if (allied) g.setLineDash([11*pixel, 8*pixel])
  else {
    g.fillStyle = primary ? '#d90d2e52' : live ? '#ed422640' : '#e1143029'
    g.fill(path)
    if (live || primary) stripes(g, path, length, pixel)
  }
  g.lineJoin = 'miter'
  g.lineWidth = (allied ? 5 : primary ? 8 : 5)*pixel
  g.strokeStyle = allied ? '#102859' : ink
  g.stroke(path)
  g.lineWidth = (allied ? 2.8 : primary ? 5 : 2.6)*pixel
  g.strokeStyle = allied ? '#89e8ff' : hot ? '#ff8950' : coral
  g.stroke(path)

  if (!allied && primary && !live && age > 0) {
    // The stepped outline only travels along the axes, so its exact
    // perimeter is known. One clockwise highlight closes at impact.
    const perimeter = round ? 6*r + 2*Math.max(r,length) : 4*r + 2*length
    g.setLineDash([perimeter*age, perimeter])
    g.lineWidth = 3*pixel
    g.strokeStyle = hot ? flash : gold
    g.stroke(path)
  }
  if (!allied && length > 28*pixel)
    bearing(g, -length*(quiet ? .4 : .8-.6*age), pixel, primary ? (hot ? flash : gold) : '#ff9772')
  g.restore()
}
