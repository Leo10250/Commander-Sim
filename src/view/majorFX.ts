import { TYPES, type Kind, type Zone } from '../game/content'
import { STAMINA, TILT, clamp, dist2, isWinding, type Frame, type Side, type Vec } from '../game/model'
import { boundPose } from './releaseAim'
import { activeTechnique } from '../game/map'
import { affected, diveLanding } from '../game/skirmish'
import { t } from '../i18n'
import { lights, type Brush } from './art'
import { say } from './insight'
import { enemyHealth } from './enemyHealth'

const tau = Math.PI * 2,
  ink = '#11182f',
  amber = '#ffde71',
  red = '#ff967f',
  ice = '#92ffed'
export const isSpecial = (z: Zone) => !!z.trail && TYPES[z.trail].major && TYPES[z.trail].attack === z.kind
const colors: Partial<Record<Kind, string>> = {
  tank: '#ffbc64',
  dragon: '#ff7338',
  wizard: '#dc90ff',
  troll: '#d6e54b',
  titan: '#ffcd87',
  ufo: '#66ffe5',
}
function response(k: Kind) {
  switch (k) {
    case 'tank':
      return say('Sidestep', '横向闪避')
    case 'dragon':
      return say('Dodge dive', '躲开俯冲')
    case 'ufo':
      return say('Leave beam', '离开光束')
    case 'wizard':
      return say('Dodge spell', '躲开法术')
    case 'troll':
      return say('Dodge club', '躲开重棒')
    case 'titan':
      return say('Leave ring', '离开震圈')
    default:
      return ''
  }
}

// Draw within the same geometry as the host. A tank lane has treads, the
// beam has a bright core. Raised fists, a rune and a wing identify circles.
export function tell(g: Brush, z: Zone, scale: number, own: boolean) {
  if (!isSpecial(z)) return
  const k = z.trail!,
    a = clamp(1 - z.left / z.total, 0, 1)
  const progress = Math.max(0, Math.hypot(z.tx - z.x, z.ty - z.y) * a)
  g.save()
  g.strokeStyle = own ? amber : '#fff5c8'
  g.fillStyle = colors[k]!
  g.lineWidth = 2 / scale
  if (k === 'tank' || k === 'ufo') {
    const length = Math.hypot(z.tx - z.x, z.ty - z.y)
    if (k === 'tank') {
      for (let x = 4; x < length - 4; x += 13) {
        for (const i of [-1, 1]) g.fillRect(x, i * z.radius * 0.7 - 3, 5, 6)
      }
    } else {
      g.fillRect(0, -2, progress, 4)
      for (let i = 1; i <= 3; i++) {
        g.beginPath()
        const x = (length * i) / 4
        g.moveTo(x - 4, -8)
        g.lineTo(x, 0)
        g.lineTo(x - 4, 8)
        g.stroke()
      }
    }
    if (!own && length > 38)
      for (const s of [-1, 1]) {
        const x = length * 0.55,
          y = (z.radius + 11) * s
        g.beginPath()
        g.moveTo(x - 7, y + 6 * s)
        g.lineTo(x, y + 13 * s)
        g.lineTo(x + 7, y + 6 * s)
        g.stroke()
      }
  } else {
    g.translate(z.tx, z.ty)
    if (k === 'wizard') {
      g.rotate(Math.PI * 0.25)
      g.strokeRect(-16, -16, 32, 32)
      g.rotate(Math.PI * 0.25)
      g.strokeRect(-16, -16, 32, 32)
    } else if (k === 'dragon') {
      const to = diveLanding(z)
      g.beginPath()
      g.arc(to.x - z.tx, to.y - z.ty, 10, 0, tau)
      g.stroke()
      for (const d of [-1, 1]) {
        g.beginPath()
        g.moveTo(0, 1)
        g.lineTo(d * 27, -15)
        g.lineTo(d * 18, 3)
        g.lineTo(d * 14, -2)
        g.lineTo(0, 10)
        g.fill()
      }
    } else {
      const count = k === 'titan' ? 8 : 4
      for (let i = 0; i < count; i++) {
        g.rotate(tau / count)
        const y = z.radius * 0.7
        g.beginPath()
        g.moveTo(-6, y + 4)
        g.lineTo(0, y - 7)
        g.lineTo(6, y + 4)
        g.stroke()
      }
    }
  }
  g.restore()
}

function impact(g: Brush, f: Frame, s: Side, k: Kind, quiet: boolean) {
  const state = f.basin!.teams[s].majorState
  const z = state.strike
  const a = (f.tick - state.impact) / 20
  if (!z || a < 0 || a >= 1) return
  const color = colors[k]!
  g.save()
  g.scale(1, TILT)
  g.globalAlpha *= quiet ? 0.54 : 1 - a * a
  g.strokeStyle = color
  if (k === 'tank' || k === 'ufo') {
    g.beginPath()
    g.moveTo(z.from.x, z.from.y)
    g.lineTo(z.to.x, z.to.y)
    g.lineWidth = k === 'ufo' ? 13 : 6
    if (k === 'tank') g.setLineDash([11, 5])
    g.stroke()
    g.strokeStyle = '#fffec6'
    g.lineWidth = 3
    g.stroke()
  } else {
    g.translate(z.to.x, z.to.y)
    const r = quiet ? z.radius : z.radius * (0.45 + 0.55 * a)
    g.beginPath()
    g.arc(0, 0, r, 0, tau)
    g.lineWidth = quiet ? 3 : 6 - 4 * a
    g.stroke()
    if (k === 'titan' || k === 'troll') {
      g.strokeStyle = ink + 'bb'
      g.lineWidth = 3
      for (let j = 0; j < 7; j++) {
        g.rotate(tau / 7)
        g.beginPath()
        g.moveTo(0, 6)
        g.lineTo(6, r * 0.4)
        g.lineTo(-3, r * 0.5)
        g.lineTo(1, r * 0.88)
        g.stroke()
      }
    }
  }
  g.restore()
}

type Text = (p: Vec, dy: number, label: string, c: string, size: number) => void
export function majorDetails(g: Brush, f: Frame, me: Side, scale: number, quiet: boolean, text: Text) {
  const b = f.basin!,
    h = f.heroes[me]
  const hostile = b.zones.find((z) => z.owner !== me && isSpecial(z) && affected(z, h, 36))
  for (const s of [me, (1 - me) as Side]) {
    const q = b.teams[s],
      state = q.majorState
    const u = f.armies[s][q.major]
    if (!u?.kind || !u.hp || !TYPES[u.kind].major) continue
    const k = u.kind,
      hp = u.hp / TYPES[k].hp,
      own = s === me
    const deployed = state.deployed >= 0 && f.tick - state.deployed < 155
    const engaged = state.mode === 'windup'
    const exposed = state.openUntil > f.tick
    const seen = dist2(u, h) < 395 ** 2
    const color = lights[s]
    const threat = engaged && hostile?.owner === s
    const name = t(
      k === 'dragon' &&
        q.path === 'mythic' &&
        q.phase === 3 &&
        activeTechnique(b, s) === 'industry' &&
        q.assetSlot !== q.major
        ? 'thunder'
        : k,
    )
    const caption = own
      ? name + (u.recovering ? say(' · Care', ' · 休整') : '')
      : say('Enemy ', '敌方') + name + (exposed && seen ? say(' · Exposed', ' · 破绽') : '')
    const nearHero = dist2(u, h) < (68 / scale) ** 2
    const other = b.teams[1 - s],
      v = f.armies[1 - s][other.major]
    const adjacent = own && v?.hp && Math.abs(v.x - u.x) * scale < 100 && Math.abs(v.y - u.y) * scale < 80
    const below = own && (nearHero || adjacent)
    let dy = below ? 28 / scale : k==='dragon' ? -70 - 6/scale : k==='ufo' ? -56 : -51
    if (Math.abs(u.x - h.x) * scale < 94) {
      const offset = (u.y - h.y) * TILT
      if (below) dy = Math.max(dy, 21 / scale - offset)
      else if (Math.abs(dy + offset) * scale < 82) dy = -(64 / scale + 30) - offset
    }
    if (!own && v?.hp && Math.abs(u.x - v.x) * scale < 155 && Math.abs(u.y - v.y) * scale < 98)
      dy = Math.min(dy, (v.y - u.y) * TILT - 58)
    impact(g, f, s, k, quiet)
    g.save()
    g.translate(u.x, u.y * TILT)
    if (deployed || engaged || exposed || u.recovering) {
      const radius = deployed && !quiet ? 19 + Math.max(0, 1 - (f.tick - state.deployed) / 100) * 24 : 21
      g.strokeStyle = exposed ? '#ffc897' : u.recovering ? ice : color
      g.lineWidth = 2.5 / scale
      g.beginPath()
      g.ellipse(0, 0, radius, radius * 0.51, 0, 0, tau)
      g.stroke()
      if (engaged || deployed) {
        g.fillStyle = engaged && !own ? red : amber
        for (const d of [-1, 1]) {
          g.fillRect(d * 20 - 1, -26, 3, 11)
          g.fillRect(d * 20 - 1, -12, 3, 3)
        }
      }
    }
    const bar = dy + 6 / scale,
      width = 47 / scale
    if (!own && f.soloGrowth) {
      g.save()
      g.scale(1 / scale, 1 / scale)
      enemyHealth(g, 0, bar * scale, 47, hp)
      g.restore()
    } else {
      g.fillStyle = ink
      g.fillRect(-width / 2 - 2 / scale, bar - 2 / scale, width + 4 / scale, 8 / scale)
      g.fillStyle = hp <= 0.2 ? red : u.recovering ? ice : color
      g.fillRect(-width / 2, bar, width * hp, 4 / scale)
    }
    if (exposed) {
      g.fillStyle = '#ffeda8'
      g.fillRect(-width / 2, bar + (!own && f.soloGrowth ? 11 : 6) / scale, width * clamp((state.openUntil - f.tick) / 50, 0, 1), 2 / scale)
    }
    g.restore()
    if (threat || deployed || scale >= 0.76 || seen)
      text(u, dy, caption, threat ? red : exposed ? amber : color, 13)
  }
}

export function insideTell(f: Frame, me: Side) {
  return f.basin?.zones.find((z) => z.owner !== me && isSpecial(z) && affected(z, f.heroes[me]))
}
export function escapeCue(f: Frame, me: Side) {
  const h = f.heroes[me]
  const z = insideTell(f, me) ?? f.basin?.zones.find(q=>q.owner!==me&&
       ((q.player&&q.kind==='shell') || (q.owner===-1&&
         (q.kind==='spell'||q.kind==='beam'||q.kind==='dive'||q.kind==='slam'||q.kind==='fire')))
       &&affected(q,h))
  if (!z || !h.hp) return ''
  if (boundPose(f,me) || h.act==='stagger') return say('Incoming · Dodge locked','攻击将至 · 暂无法闪避')
  const canCancel = h.act === 'windup' || (h.act === 'light' && (isWinding(h) || h.time >= 0.21))
  const dash = !h.dash && h.stamina >= STAMINA.dash && (canCancel || h.act === 'idle' || h.act === 'block')
  const what=z.kind==='shell'?say('Leave blast area','离开弹着区'):z.trail?response(z.trail):z.kind==='beam'?say('Sidestep beam','侧移避开光束'):
    z.kind==='fire'?say('Leave the fire','离开火焰'):say('Leave ring','离开红圈')
  return what + (dash ? say(' · Space', ' · 空格') : '')
}
