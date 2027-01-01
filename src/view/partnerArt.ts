import { maxHealth } from '../game/vitals'
import { SOLDIER_HP, TILT, clamp, dist2, type Fighter, type Kingdoms, type Side, type Vec } from '../game/model'
import { TYPES } from '../game/content'
import { say } from '../i18n'
import type { Brush } from './art'
import { playerColor } from './playerColors'

const ink = '#081b2f'

export function partnerPin(g: Brush, x: number, y: number, radius = 8, seat: Side = 1) {
  const c = playerColor(seat)
  g.save()
  g.translate(Math.round(x), Math.round(y))
  g.rotate(Math.PI / 4)
  const half = radius / Math.SQRT2
  g.strokeStyle = ink
  g.lineWidth = 4
  g.strokeRect(-half, -half, half * 2, half * 2)
  g.fillStyle = c.base
  g.fillRect(-half, -half, half * 2, half * 2)
  g.fillStyle = c.light
  g.fillRect(-half / 2, -half / 2, half, half)
  g.restore()
}

export function partnerMark(
  g: Brush, ally: Fighter, me: Vec, ox: number, oy: number, z: number,
  width: number, height: number, masks?: readonly DOMRectReadOnly[], aboard = false,
  mode?: Kingdoms, seat: Side = 1, mounted = false, expeditionMax?: number,
) {
  let pointer: Vec | undefined
  const tilt = expeditionMax===undefined ? TILT : 1
  const x = Math.round(ox + ally.x * z)
  const y = Math.round(oy + ally.y * z * tilt)
  const blocked = (px: number, py: number) => masks?.some(rect =>
    px > rect.left - 56 && px < rect.right + 56 && py > rect.top - 43 && py < rect.bottom + 23)
  const maximum = expeditionMax ?? (ally.kind ? TYPES[ally.kind].hp : ally.back ? SOLDIER_HP : maxHealth(ally))
  const hp = clamp(ally.hp / maximum, 0, 1)
  const dye = playerColor(seat), accent = dye.base
  const onScreen = x > 28 && x < width - 28 && y > 70 && y < height - 12 && !blocked(x, y - 25)
  // The pilot is drawn on deck. Keep the bearing when the city is off screen.
  if (onScreen && aboard) return
  g.save()
  if (onScreen) {
    g.translate(x, y)
    g.beginPath()
    g.ellipse(0, 1, 14 * z, 5 * z, 0, 0, Math.PI * 2)
    g.lineWidth = 4
    g.strokeStyle = ink
    g.stroke()
    g.lineWidth = 2
    g.strokeStyle = accent
    g.stroke()
    // When the players line up vertically, an overhead bar on the lower
    // figure would cover the other player's face or chevron. A rider's
    // health also stays below the wings, clear of the dragon's belly.
    const dy = (ally.y - me.y) * z * tilt
    const below = mounted || Math.abs(ally.x - me.x) * z < 36 && dy >= -16 && dy < 95 * Math.max(1, z)
    const top = below ? 26 : -Math.max(31, Math.round(43 * z)) - 18
    partnerPin(g, 0, below ? top - 10 : top + 13, 6, seat)
    g.fillStyle = ink
    g.fillRect(-21, top, 42, 8)
    g.fillStyle = accent
    g.fillRect(-19, top + 2, Math.max(1, Math.round(38 * hp)), 4)
    if (hp < .25) {
      g.strokeStyle = '#fffdeb'
      g.lineWidth = 1
      g.strokeRect(-20.5, top + .5, 41, 7)
    }
  } else {
    // Follow the bearing in screen space, pulling the pointer just inside
    // any fixed HUD panel it would otherwise disappear behind.
    const dx = x - width / 2, dy = y - height / 2
    const length = Math.max(1, Math.hypot(dx, dy))
    let reach = Math.min(1, (width / 2 - 70) / Math.abs(dx), (height / 2 - 92) / Math.abs(dy))
    while (reach * length > 120 && blocked(width / 2 + dx * reach, height / 2 + dy * reach))
      reach -= 12 / length
    pointer = { x: Math.round(width / 2 + dx * reach), y: Math.round(height / 2 + dy * reach) }
    g.translate(pointer.x, pointer.y)
    g.save()
    g.rotate(Math.atan2(dy, dx))
    g.beginPath()
    g.moveTo(13, 0)
    g.lineTo(-8, -10)
    g.lineTo(-4, 0)
    g.lineTo(-8, 10)
    g.closePath()
    g.strokeStyle = ink
    g.lineWidth = 4
    g.lineJoin = 'round'
    g.stroke()
    g.fillStyle = accent
    g.fill()
    g.restore()
    const label = (mode==='war'?say('Rival player','敌对玩家'):say('Partner', '队友')) + ' · ' + Math.ceil(Math.sqrt(dist2(ally, me)) / 10)
    g.font = '800 14px Barlow, "Microsoft YaHei", sans-serif'
    const half = Math.ceil(g.measureText(label).width / 2) + 7
    g.fillStyle = ink
    g.fillRect(-half, 15, 2 * half, 24)
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    g.fillStyle = dye.ink
    g.fillText(label, 0, 31)
    g.fillStyle = accent
    g.fillRect(-half + 2, 35, (2 * half - 4) * hp, 2)
  }
  g.restore()
  return pointer
}
