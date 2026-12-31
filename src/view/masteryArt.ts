import { TILT, type Fighter, type Release } from '../game/model'
import type { BashStyle, TeamView } from '../game/content'
import { attackShape } from '../game/weapons'
import { playerBash } from './playerAim'
import { SKILLS } from '../game/skillRules'
import { readyJ } from '../game/mastery'
import { stamp, type Brush } from './art'

const ink = '#101b32'
const colors = { '#': ink, w: '#fffde4', m: '#68fff4', d: '#128aa7', g: '#ffce46', o: '#f57821' }
const marks = {
  riposte: [
    '...#....####',
    '..#g#..#www#',
    '.#gwg##wwg#.',
    '..#g##wwg#..',
    '.#.##wwg#...',
    '#g###wg#....',
    '.#gwgg#.....',
    '..#oggg#....',
    '.#g###og#...',
    '#w#...##....',
    '.#..........',
  ],
  rally: [
    '.##.........',
    '#wg########.',
    '.#g#ggwgggg#',
    '.#g#ggwggg##',
    '.#g#wwwwwg#.',
    '.#g#ogwogo#.',
    '.#g#oowooog#',
    '.#g########.',
    '.#g#........',
    '.#o#........',
    '..#.........',
  ],
  rage: [
    '.....#......',
    '..#.#w#..#..',
    '.#g#gwg##g#.',
    '.#gwggggwg#.',
    '..#wgwggw#..',
    '.#ggwwwggg#.',
    '#ggwwwwwggg#',
    '.#ogwwwggo#.',
    '..#ogwgoo#..',
    '...#ooo##...',
    '....###.....',
  ],
  echo: [
    '.......#####',
    '....###wwwh#',
    '..##wwhhbb#.',
    '.#whhb####..',
    '#whb##wwh#..',
    '#wb#hhbb#...',
    '#hb#b###....',
    '#hbb#wh#....',
    '.#bbb##.....',
    '..#d#.......',
    '...#........',
  ],
  horn: [
    '.......##...',
    '......#gw#.#',
    '....##hwg#b#',
    '.###hwwhg##.',
    '#gwbhbbbg#h#',
    '#og#bbhhg##.',
    '.##g##bbg#b#',
    '..#g#g##g#.#',
    '..#gg#..##..',
    '...##.......',
    '............',
  ],
}
const enamel = { ...colors, b: '#3097fb', h: '#97eaff', d: '#2358b6' }

// The status clock drains under its own icon. Leave room for the commander
// crest above the arrow and for a separate ward at shoulder height.
export function readyMarks(
  g: Brush,
  t: TeamView,
  tick: number,
  h: Fighter,
  other: Fighter,
  own: boolean,
  x: number,
  y: number,
) {
  if (!h.hp || h.back || h.slot !== -1) return
  const active = readyJ(h, t, tick)
  const echo = own && h.echoUntil !== undefined && h.echoUntil >= tick && h.act !== 'stagger'
  if (!active && !echo && (!own || (!h.buff && t.rageUntil <= tick))) return
  // Keep both players' charges on the outside when their markers meet.
  const near = !own || (other.hp > 0 && Math.abs(other.x - h.x) < 100 && Math.abs(other.y - h.y) < 60)
  const away = h.x === other.x ? (h.side ? 1 : -1) : h.x < other.x ? -1 : 1
  let left = 0, right = 0
  const mark = (id: keyof typeof marks, remaining: number) => {
    const swift = id === 'echo' || id === 'horn'
    const dir = near ? away : swift ? 1 : -1
    const distance = (own ? 36 : 39) + (dir === 1 ? right++ : left++) * 26
    g.save()
    g.translate(Math.round(x + dir * distance) - 12, Math.round(y) - 26)
    g.scale(2, 2)
    stamp(g, marks[id], 0, 0, enamel)
    g.fillStyle = ink
    g.fillRect(0, 11, 12, 3)
    g.fillStyle = swift ? enamel.h : colors.g
    g.fillRect(1, 12, Math.max(1, Math.ceil(10 * Math.min(1, remaining))), 1)
    g.restore()
  }
  if (active & 1) mark('riposte', (t.riposte! - tick) / (SKILLS.riposteTime * 60))
  if (active & 2) mark('rally', (t.rallyStrike! - tick) / (SKILLS.hornDuration * 60))
  if (!own) return
  if (t.rageUntil > tick) mark('rage', (t.rageUntil - tick) / (SKILLS.rageTime * 60))
  if (echo) mark('echo', (h.echoUntil! - tick) / SKILLS.echoTicks)
  if (h.buff > 0) mark('horn', h.buff / SKILLS.hornDuration)
}

function keyline(g: Brush, c: string, width: number) {
  g.lineWidth = width + 2.6
  g.strokeStyle = ink
  g.stroke()
  g.lineWidth = width
  g.strokeStyle = c
  g.stroke()
}

const shield = [
  '###########',
  '#wwwwwwwww#',
  '#wgggwgggo#',
  '#wgggwgggo#',
  '#wgwwwwwgo#',
  '#wgggwgggo#',
  '#wgggwgggo#',
  '.#gggwggo#.',
  '..#ggwgo#..',
  '...#ooo#...',
  '....###....',
]

// Both views share the locked ground sector. Windup and release are
// mutually exclusive. The rim stays at true reach while the cue fades.
export function bashFootprint(g: Brush, style: BashStyle, own: boolean, scale: number, windup: boolean) {
  const spec = attackShape({ back: 0 }, 'bash', style)
  const a = spec.arc / 2
  const r = spec.reach * scale
  g.save()
  g.scale(1 / scale, 1 / scale)
  g.lineJoin = 'round'
  g.beginPath()
  g.moveTo(0, 0)
  g.arc(0, 0, r, -a, a)
  g.closePath()
  g.fillStyle = own ? '#226cff22' : '#f42f1d46'
  g.fill()
  if(own){
    playerBash(g,r,a,style,windup)
    g.restore()
    return
  }
  const c = '#ff7359'
  keyline(g, c, windup ? 1.8 : 2.1)
  if (!windup) {
    g.beginPath()
    const rim = Math.min(6, r * 0.125)
    g.arc(0, 0, r - rim / 2, -a, a)
    keyline(g, '#ff4529', rim)
    g.strokeStyle = colors.w
    g.lineWidth = rim * 0.48
    g.stroke()
    // A braced shield, a pair of outward tips or one thrust point.
    const sweep = style === 'sweep'
    for (let i = 0; i < (sweep ? 2 : 1); i++) {
      g.save()
      if (sweep) g.rotate((i ? 1 : -1) * a * 0.67)
      g.translate(r - rim - 3, 0)
      if (sweep) g.rotate(i ? Math.PI / 2 : -Math.PI / 2)
      g.beginPath()
      if (style === 'standard') {
        stamp(g, shield, -10, -5, colors)
      } else {
        g.moveTo(-8, -6)
        g.lineTo(0, 0)
        g.lineTo(-8, 6)
        keyline(g, c, 3.5)
      }
      g.restore()
    }
  }
  g.restore()
}

const spearArc = attackShape({ back: 0, weapon: 'spear' }, 'light').arc
const gold = '#ffcb42'

// The release owns its geometry even after a handback. Keep one main
// cut. Only draw the additional reach towards a confirmed second contact.
export function empoweredCut(g: Brush, e: Release, scale: number, own: boolean, progress: number) {
  const extra = e.secondary
  // The event includes Rally's available reach even on a miss.
  const widened = (e.technique ?? 0) & 2
  const spear = e.arc === spearArc
  const half = (e.arc ?? 0) / 2
  const reach = (e.radius ?? 0) * scale
  const a = widened && !spear ? half / SKILLS.rallyScale : half
  const r = widened && spear ? reach / SKILLS.rallyScale : reach
  g.save()
  g.scale(1, TILT)
  g.rotate(e.dir)
  g.beginPath()
  g.arc(0, 0, r, -a, a)
  const crest = 0.22 + (0.56 * Math.floor(progress * 6)) / 6
  const width = Math.min(r * 0.26, 5 + 5 * scale, 14)
  for (let step = 1; step <= 14; step++) {
    const p = step / 14,
      angle = a * (1 - 2 * p)
    const depth = p < crest ? p / crest : (1 - p) / (1 - crest)
    const length = r - width * depth
    g.lineTo(length * Math.cos(angle), length * Math.sin(angle))
  }
  g.closePath()
  g.strokeStyle = ink
  g.lineWidth = 4
  g.stroke()
  g.fillStyle = own ? '#ffae24' : '#ff523b'
  g.fill()
  g.strokeStyle = own ? '#fff9ce' : '#ffdfbb'
  g.lineWidth = 1.35
  g.stroke()
  if (extra) {
    const dx = extra.x - e.x,
      dy = extra.y - e.y
    const heading = Math.atan2(dy, dx) - e.dir
    const angle = Math.atan2(Math.sin(heading), Math.cos(heading))
    g.setLineDash([4, 4])
    g.beginPath()
    if (spear) {
      const d = Math.min(reach, Math.hypot(dx, dy) * scale)
      if (d > r) {
        g.rotate(angle)
        g.moveTo(r, 0)
        g.lineTo(d, 0)
      }
    } else if (Math.abs(angle) > a) {
      const end = Math.sign(angle) * Math.min(half, Math.abs(angle))
      g.arc(0, 0, r, Math.sign(angle) * a, end, angle < 0)
    }
    keyline(g, gold, 2.3)
  }
  g.restore()
}

const push = [
  '####.....####.....',
  '#wwm#....#wwm#....',
  '#mwwm#...#mwwm#...',
  '.#mwwm#...#mwwm#..',
  '..#mwwm#...#mwwm#.',
  '...#mwwm#...#mwwm#',
  '..#dmmm#...#dmmm#.',
  '.#dmmm#...#dmmm#..',
  '#dmmm#...#dmmm#...',
  '#dmm#....#dmm#....',
  '####.....####.....',
]
const star = [
  '........#........',
  '.###...#w#...###.',
  '.#w#..#gwg#..#w#.',
  '.###..#gwg#..###.',
  '.....#gwwwg#.....',
  '....#ggwwwgg#....',
  '..##ggwwwwwgg##..',
  '.#ggwwwwwwwwwgg#.',
  '#wwwwwwwwwwwwwww#',
  '.#ooggwwwwwggoo#.',
  '..##oggwwwggo##..',
  '....#ogwwwgo#....',
  '.....#ogwgo#.....',
  '.###..#gwg#..###.',
  '.#g#..#ogo#..#g#.',
  '.###...#g#...###.',
  '........#........',
]

// These accents are confirmations. A spent charge alone cannot emit one.
export function techniqueContacts(g: Brush, e: Release, scale: number) {
  if (e.secondary) {
    const x = (e.secondary.x - e.x) * scale
    const y = (e.secondary.y - e.y) * TILT * scale
    if (e.variant === 'arrow') {
      g.save()
      g.setLineDash([4, 4])
      g.beginPath()
      g.moveTo((e.endX - e.x) * scale, (e.endY - e.y) * TILT * scale)
      g.lineTo(x, y)
      keyline(g, gold, 2.3)
      g.restore()
    }
    stamp(g, star, x - 8, y - 8, colors)
  }
  if (e.riposte) {
    g.save()
    g.translate((e.riposte.x - e.x) * scale, (e.riposte.y - e.y) * TILT * scale)
    g.rotate(Math.atan2(Math.sin(e.dir) * TILT, Math.cos(e.dir)))
    // Mark the confirmed direction only. A wall can shorten the push.
    stamp(g, push, Math.min(9, (SKILLS.ripostePush * scale) / 3), -5, colors)
    g.restore()
  }
}
