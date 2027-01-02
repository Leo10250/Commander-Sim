import { TYPES, type Kind, type Zone } from '../game/content'
import { TILT, clamp, dist2, type Frame, type Side, type Vec } from '../game/model'
import { activeTechnique } from '../game/map'
import { affected } from '../game/skirmish'
import { t } from '../i18n'
import { lights, type Brush } from './art'
import { say } from './insight'
import { enemyHealth, wound } from './enemyHealth'
import { soldierDye } from './companyArt'
import { alliedZone, localSeat, playerColor } from './playerColors'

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


function impact(g: Brush, f: Frame, s: Side, k: Kind, quiet: boolean, own: boolean) {
  const state = f.basin!.teams[s].majorState
  const z = state.strike
  const a = (f.tick - state.impact) / 20
  if (!z || a < 0 || a >= 1) return
  const color = own ? '#75dfff' : colors[k]!
  g.save()
  g.scale(1, TILT)
  g.globalAlpha *= quiet ? 0.54 : 1 - a * a
  if (k === 'dragon') {
    // Debris leaves the edge of the active fire visible.
    if (!quiet) {
      for (let i=0; i<27; i++) {
        const d = z.radius * (.46 + a * (.32 + .21 * Math.cos(7*i)))
        const x = z.to.x + Math.cos(i*2.4)*d, y = z.to.y + Math.sin(i*2.4)*d - 120*a*(1-a)
        g.fillStyle = i%3 ? (own ? color : '#ff9b31') : '#ffe590'
        g.fillRect(Math.round(x), Math.round(y), 4, 7)
      }
    }
  } else if (k === 'tank' || k === 'ufo') {
    const dx=z.to.x-z.from.x,dy=z.to.y-z.from.y
    const length=Math.hypot(dx,dy)
    g.translate(z.from.x,z.from.y)
    g.rotate(Math.atan2(dy,dx))
    if(k==='ufo'){
      const width=quiet?4:Math.ceil(9*(1-a))
      g.fillStyle=color
      g.fillRect(0,-width,length,2*width)
      g.fillStyle='#fffec6'
      g.fillRect(0,-2,length,4)
    }else{
      for(let x=0;x<length;x+=15)for(const dir of [-1,1]){
        const y=dir*z.radius*.65-(quiet?0:Math.round(12*a))
        g.fillStyle='#603932'
        g.fillRect(x,y,10,6)
        g.fillStyle=color
        g.fillRect(x,y,8,3)
      }
    }
  } else {
    g.translate(z.to.x, z.to.y)
    // Fragments and sparks replace the outline as soon as the hit resolves.
    const count=k==='titan'?24:k==='wizard'?18:12
    for(let i=0;i<count;i++){
      const r=z.radius*(quiet ? .7 : .32+a*(.41+.25*Math.sin(i*7)))
      const x=Math.round(Math.cos(i*tau/count)*r)
      const y=Math.round(Math.sin(i*tau/count)*r-(quiet?0:a*(1-a)*(60+i%4*21)))
      const w=k==='titan'?8:5
      g.fillStyle=own?'#2144ac':k==='wizard'?'#7e2da7':ink
      g.fillRect(x-w/2-1,y-2,w+2,w+2)
      g.fillStyle=color
      g.fillRect(x-w/2,y-2,w,w-1)
      g.fillStyle='#fffec6'
      g.fillRect(x-1,y-2,k==='wizard'?2:3,k==='wizard'?8:2)
    }
  }
  g.restore()
}

type Text = (p: Vec, dy: number, label: string, c: string, size: number) => void
export function majorDetails(g: Brush, f: Frame, me: Side, scale: number, quiet: boolean, text: Text) {
  const b = f.basin!,
    h = f.heroes[me]
  for (const s of [me, (1 - me) as Side]) {
    const q = b.teams[s],
      state = q.majorState
    const u = f.armies[s][q.major]
    if (!u?.kind || !u.hp || !TYPES[u.kind].major) continue
    const dye=soldierDye(f,s,q.major)
    const k = u.kind,
      hp = u.hp / TYPES[k].hp,
      own = s === me && !(b.journey?.realms?.mode==='war' && dye!==localSeat(f))
    const deployed = state.deployed >= 0 && f.tick - state.deployed < 155
    const engaged = state.mode === 'windup'
    const exposed = state.openUntil > f.tick
    const seen = dist2(u, h) < 395 ** 2
    const color = typeof dye==='number' ? playerColor(dye).ink : lights[s]
    const threat = engaged && b.zones.some(z=>z.owner===s && z.source===q.major &&
      !alliedZone(f,me,z) && isSpecial(z) && affected(z,h,36))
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
    impact(g, f, s, k, quiet, own)
    g.save()
    g.translate(u.x, u.y * TILT)
    if (deployed || u.recovering || (k !== 'dragon' && exposed)) {
      const radius = deployed && !quiet ? 19 + Math.max(0, 1 - (f.tick - state.deployed) / 100) * 24 : 21
      g.strokeStyle = exposed ? '#ffc897' : u.recovering ? ice : color
      g.lineWidth = 2.5 / scale
      g.beginPath()
      g.ellipse(0, 0, radius, radius * 0.51, 0, 0, tau)
      g.stroke()
      if (deployed) {
        g.fillStyle = amber
        for (const d of [-1, 1]) {
          g.fillRect(d * 20 - 1, -26, 3, 11)
          g.fillRect(d * 20 - 1, -12, 3, 3)
        }
      }
    }
    const bar = dy + 6 / scale,
      width = 47 / scale
    const wounded=wound(u.hp,TYPES[k].hp)!==undefined
    if (wounded && !own && f.soloGrowth) {
      g.save()
      g.scale(1 / scale, 1 / scale)
      enemyHealth(g, 0, bar * scale, 47, hp)
      g.restore()
    } else if(wounded) {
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
