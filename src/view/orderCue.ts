import { rallyArrows } from './supportArt'
import {
  CAMPS,
  homeSign,
  dist2,
  guardRadius,
  foe,
  TILT,
  type Frame,
  type Side,
  type Fighter,
  type Vec,
} from '../game/model'
import { TYPES, isSupport } from '../game/content'
import { CALL_RADIUS, canCall } from '../game/fieldCommand'
import { hasCamp } from '../game/map'
import { breachTarget } from '../game/breach'
import { edgeOf } from '../game/rampart'
import { SKILLS } from '../game/skillRules'
import type { Brush } from './art'

let intent = ''
export function listenForOrderPreview(root: HTMLElement) {
  intent = ''
  for (const key of root.querySelectorAll<HTMLElement>('[data-order], [data-act="pin"]')) {
    const enter = () => {
      intent = key.dataset.order ?? 'pin'
    }
    const leave = () => {
      intent = ''
    }
    key.addEventListener('pointerenter', enter)
    key.addEventListener('focus', enter)
    key.addEventListener('pointerleave', leave)
    key.addEventListener('blur', leave)
    key.addEventListener('pointerdown', leave)
  }
}
// Aiming an order is entirely local. Responses depend on the authoritative
// tick, and never enqueue combat actions or delay animation of a real hit.
export function orderCue(g: Brush, f: Frame, s: Side, h: Fighter, z: number, quiet: boolean) {
  const response = h.orderTick > 0 && f.tick - h.orderTick < 57
  const horn = h.buff > SKILLS.hornDuration - 0.93
  const face = f.growth && h.hp > 0 ? breachTarget(f.basin!, s, h) : undefined
  if (face) {
    const edge = edgeOf(face)!
    const pulse = quiet ? 0 : Math.sin(f.tick * .11)
    const focus = (intent || h.order) === 'charge'
    g.save()
    g.translate(edge.x, edge.y * TILT)
    g.scale(1, TILT)
    g.transform(edge.dx, edge.dy, edge.nx, edge.ny, 0, 0)
    g.beginPath()
    const half = edge.len / 2 - 7
    for (const dir of [-1, 1]) {
      g.moveTo(dir * half, 5)
      g.lineTo(dir * half, -22)
      g.lineTo(dir * (half - 13), -22)
    }
    if (focus || !face.hp) {
      for (const offset of [-16, 0, 16]) {
        const y = (face.hp ? -38 : 0) + offset + 5 * pulse
        g.moveTo(-11, y - 8)
        g.lineTo(0, y)
        g.lineTo(11, y - 8)
      }
    }
    g.lineJoin = 'round'
    g.strokeStyle = '#18182c'
    g.lineWidth = 6 / z
    g.stroke()
    g.strokeStyle = face.hp ? '#ffca75' : '#88efd8'
    g.lineWidth = 3 / z
    g.stroke()
    g.restore()
  }
  if (!response && !horn && !intent) return
  const team = f.basin!.teams[s]
  const key = intent || h.order
  const home = key === 'hold' && !intent && h.post ? h.post : h
  const radius = guardRadius(f.growth ? f.count[s] : f.size)
  const tint = horn ? '#a9ffc5' : '#ffe995'
  g.save()
  const ring = (center: Vec, r: number) => {
    g.beginPath()
    g.ellipse(center.x, center.y * TILT, r, r * TILT, 0, 0, Math.PI * 2)
    g.setLineDash([10, 8])
    g.lineWidth = 2 / z
    g.strokeStyle = tint
    g.stroke()
    g.setLineDash([])
  }
  if (intent === 'hold') ring(home, radius)
  const calling = intent === 'follow' && f.soloGrowth
  if (intent === 'follow') ring(h, calling ? CALL_RADIUS : f.growth ? radius : 76)
  const progress =
    quiet || intent ? 0 : Math.max(0, 1 - (horn ? SKILLS.hornDuration - h.buff : (f.tick - h.orderTick) / 60))
  if (!quiet && !intent) g.globalAlpha = Math.min(1, progress * 2)
  const tip = (x: number, y: number, a: number, length: number) => {
    const dx = Math.cos(a),
      dy = Math.sin(a)
    g.moveTo(x - length * dx + dy * length * 0.7, y - length * dy - dx * length * 0.7)
    g.lineTo(x, y)
    g.lineTo(x - length * dx - dy * length * 0.7, y - length * dy + dx * length * 0.7)
  }
  g.beginPath()
  if (key === 'charge' && !horn && !face && hasCamp(f.basin, foe(s))) {
    const camp = CAMPS[foe(s)]
    const a = team.sightedAt===undefined ? (homeSign(s)>0 ? 0 : Math.PI) : Math.atan2((camp.y - h.y) * TILT, camp.x - h.x)
    for (let i = 0; i < 3; i++) {
      const d = (65 + i * 15 - 12 * progress) / z
      tip(h.x + Math.cos(a) * d, h.y * TILT + Math.sin(a) * d, a, 9 / z)
    }
  }
  let shown = 0
  for (const u of f.armies[s]) {
    if (
      !u.hp ||
      !u.kind ||
      (!horn &&
        (u.guard || u.busy ||
          (u.group && !(calling && team.squads[u.group-1] && canCall(h,team.squads[u.group-1]!))) ||
          (key === 'pin' ? !isSupport(u.kind) : team.pin && key !== 'follow' && isSupport(u.kind))))
    )
      continue
    const sq = dist2(u, f.growth && !horn ? home : h)
    if (sq > 440 ** 2 || sq < 39 ** 2 || ++shown > 14) continue
    if(horn){
      const rise=TYPES[u.kind].major?62:36
      rallyArrows(g,u.x,u.y*TILT-(rise-8*progress),Math.max(1,1.4/z))
      continue
    }
    if (TYPES[u.kind].major) continue
    if (key === 'charge') tip(u.x, u.y * TILT - (23 - 6 * progress) / z, -Math.PI / 2, 5 / z)
    else if (key === 'follow') {
      const a = Math.atan2((h.y - u.y) * TILT, h.x - u.x)
      tip(u.x + (Math.cos(a) * 12) / z, u.y * TILT + (Math.sin(a) * 12) / z, a, 6 / z)
    } else if (key === 'pin' || sq <= radius ** 2) {
      g.moveTo(u.x - 7 / z, u.y * TILT + 2 / z)
      g.lineTo(u.x + 7 / z, u.y * TILT + 2 / z)
    }
  }
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.strokeStyle = '#10213d'
  g.lineWidth = 5 / z
  g.stroke()
  g.strokeStyle = tint
  g.lineWidth = 2 / z
  g.stroke()
  g.restore()
}
