import { BLADE_REACH, bladeFan, type Crown } from '../game/crown'
import { TILT, clamp, dist2, type Fighter } from '../game/model'
import { canvas, stamp, type Brush } from './art'
import { say } from './insight'

const ink = '#15172f', gold = '#ffca4a', white = '#fffbd5', ice = '#83ffff'
export const crownName = () => say('Crown of Blades', '万剑王冠')
export const crownReward = (equipped: boolean) => equipped
  ? say('+1 flying sword', '飞剑 +1')
  : say('Attacks launch 3 flying swords', '攻击时射出 3 把飞剑')

let art: HTMLCanvasElement | undefined
function sword(g: Brush, x: number, y: number, size: number, angle: number) {
  if (!art) {
    const sheet = canvas(15, 30)
    stamp(sheet, [
      '.......#.......',
      '......#w#......',
      '......#w#......',
      '.....#wci#.....',
      '.....#wci#.....',
      '....#wwcii#....',
      '....#wccbi#....',
      '....#wccbi#....',
      '....#wccbi#....',
      '....#wcwbi#....',
      '....#wcwbi#....',
      '....#wcwbi#....',
      '....#wcwbi#....',
      '....#wcwbi#....',
      '....#wccbi#....',
      '#...#wccbi#...#',
      '#w#.#wccbi#.#w#',
      '#wg###wci###gw#',
      '.#wwg##g##gww#.',
      '..#gwwgwgwwg#..',
      '...#agwcwga#...',
      '....##gcg##....',
      '......#g#......',
      '......#a#......',
      '......#g#......',
      '......#a#......',
      '.....#ggg#.....',
      '.....#wcg#.....',
      '......#g#......',
      '.......#.......',
    ], 0, 0, { '#': ink, w: white, c: ice, b: '#3088eb', i: '#6ac6f5', g: gold, a: '#be5c29' })
    art = sheet.canvas
  }
  g.save()
  g.imageSmoothingEnabled = false
  g.translate(x, y)
  g.rotate(angle)
  g.scale(size, size)
  g.drawImage(art, -7.5, -15)
  g.restore()
}

function glint(g: Brush, x: number, y: number, size: number) {
  g.fillStyle = gold
  g.fillRect(x - size, y - 1, 2 * size, 2)
  g.fillRect(x - 1, y - size * 1.4, 2, size * 2.8)
  g.fillStyle = white
  g.fillRect(x - 2, y - 2, 4, 4)
}

// A dropped Crown leaves the three swords planted around it. Their tips
// are the starting points for the new bearer's draw, even after a death.
function planted(i: number) {
  const side = i % 3 - 1
  return { x: side * 62, y: side ? 1 : -54, angle: Math.PI + side * .21 }
}

export function fallenBlades(g: Brush, dropped: number, tick: number, reduced: boolean) {
  const age = tick - dropped
  for (let i = 0; i < 3; i++) {
    const p = planted(i)
    const a = dropped / 40 + i * 2 * Math.PI / 3
    const t = reduced ? 1 : clamp((age - 2 * i) / 15, 0, 1)
    const x = Math.cos(a) * 65 * (1-t) + p.x * t
    const y = (Math.sin(a) * 46 - 16) * (1-t) + p.y * t - Math.sin(Math.PI * t) * 54
    if (t === 1) {
      g.fillStyle = '#170f295e'
      g.fillRect(p.x-12, p.y+12, 24, 6)
      const dust = (age - 15 - 2 * i) / 17
      if (!reduced && dust < 1) {
        glint(g, x, y+12, 23 * (1-dust))
        for (let j = 0; j < 9; j++) {
          g.fillStyle = j % 3 ? gold : white
          g.fillRect(x + Math.sin(j*1.7)*dust*32, y+12 - Math.sin(Math.PI*dust)*(14 + j*2), 3, 4)
        }
      }
    }
    sword(g, x, y, 1.38, p.angle * t)
  }
}

// Drawn directly over the chest, before it is claimed.
export function bladeBeacon(g: Brush, equipped: boolean, clock: number, z: number) {
  const glow = g.createLinearGradient(0, -184, 0, -21)
  glow.addColorStop(0, '#ffce3900')
  glow.addColorStop(1, '#ffe16c88')
  g.fillStyle = glow
  g.beginPath()
  g.moveTo(-56, -184)
  g.lineTo(56, -184)
  g.lineTo(19, -21)
  g.lineTo(-19, -21)
  g.fill()
  const y = -82 + 5 * Math.sin(clock * 2.3)
  if (!equipped) for (const side of [-1, 1]) sword(g, side * 20, y + 11, 1.56, side * .58)
  sword(g, 0, y, 2.2, 0)
  for (let i = 0; i < 7; i++) {
    const phase = (i * .37 + clock * .61) % 1
    g.globalAlpha = Math.sin(phase * Math.PI)
    glint(g, Math.sin(i * 3.97 + .84) * 42, -34 - phase * 96, 4 + i % 4)
  }
  g.globalAlpha = 1
  g.translate(0, 30)
  g.scale(1 / z, 1 / z)
  const text = (equipped ? crownReward(true) : crownName()) + say(' · Walk in', ' · 走近拾取')
  g.font = '800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign = 'center'
  const half = Math.ceil(g.measureText(text).width / 2) + 10
  g.fillStyle = ink
  g.fillRect(-half, -14, half * 2, 26)
  g.fillStyle = gold
  g.fillRect(-half, 10, half * 2, 2)
  g.fillText(text, 0, 4)
}

function trails(g: Brush, v: NonNullable<Crown['volley']>, t: number, reduced: boolean, tilt: number) {
  const fan = bladeFan(v)
  const front = reduced ? .9 : 1 - (1 - Math.min(1, t * 1.5)) ** 3
  const fade = Math.min(1, 2 * (1 - t))
  const color = v.heavy ? gold : ice
  g.save()
  g.translate(v.x, v.y * tilt - 12)
  for (const [i, end] of fan.entries()) {
    const dx = end.x - v.x, dy = (end.y - v.y) * tilt
    const angle = Math.atan2(dy, dx), d = front * Math.hypot(dx, dy)
    g.save()
    g.rotate(angle)
    const tail = reduced ? 0 : t * t * d
    for (const [width, alpha] of [[22, .19], [8, .56], [3, .95]]) {
      g.globalAlpha = alpha * fade
      g.fillStyle = width === 3 ? white : color
      const w = width * (v.heavy ? 1 : .72)
      g.beginPath()
      g.moveTo(tail, 0)
      g.lineTo(d, -w)
      g.lineTo(d + 24, 0)
      g.lineTo(d, w)
      g.fill()
    }
    g.globalAlpha = fade
    sword(g, d - 13, 0, v.heavy ? 2.36 : 1.74, Math.PI / 2)
    if (!reduced) for (let k = 0; k < 9; k++) {
      const offset = Math.sin(i * 13 + k * 8) * (9 + t * 35)
      g.fillStyle = k % 2 ? color : white
      g.fillRect((.1 * k + .08) * d, offset, 4 + k % 3, 3)
    }
    g.restore()
  }
  for (const p of v.hits) {
    if (dist2(v, p) > (front * BLADE_REACH + 22) ** 2) continue
    g.globalAlpha = fade
    glint(g, p.x - v.x, (p.y - v.y) * tilt, 8 + 12 * fade)
  }
  g.restore()
}

export function crownEffects(g: Brush, h: Fighter, crown: Crown, tick: number, z: number, reduced: boolean, tilt = TILT) {
  const age = tick - crown.at, clock = reduced ? 0 : tick / 60
  const v = crown.volley
  const t = v ? (tick - v.at) / (v.heavy ? 28 : 17) : 1
  if (v && t < 1) trails(g, v, t, reduced, tilt)
  if (!h.hp || h.back) return
  g.save()
  g.translate(h.x, h.y * tilt)
  const acquiring = !reduced && age < 54 && dist2(h, crown) < 510 ** 2
  const radius = 45 + 2 * crown.blades
  const charged = h.act === 'heavy' && h.time < .47
  for (let i = 0; i < crown.blades; i++) {
    const orbit = clock * 1.24 + i * Math.PI * 2 / crown.blades
    const dx = Math.cos(orbit), dy = Math.sin(orbit)
    let x = dx * radius, y = -19 + dy * radius * .75
    let angle = charged ? h.dir + Math.PI / 2 : dx * .44
    let scale = charged ? 1.65 : 1.06
    if (acquiring) {
      const p = planted(i)
      const u = clamp((age - 6 - i * 3) / 36, 0, 1)
      const t = u*u*(3 - 2*u)
      const leap = Math.sin(Math.PI * u)
      x += (crown.x - h.x + p.x - x) * (1 - t) + leap * (i%3-1) * 16
      y += ((crown.y - h.y) * tilt + p.y - y) * (1 - t) - leap * 96
      angle += (p.angle - angle) * (1-t) + (u === 0 ? Math.sin(age * 1.33) * .09 : 0)
      scale += .32 * (1-t) + .35 * leap
      if (u > 0 && u < .35) glint(g, crown.x-h.x+p.x, (crown.y-h.y)*tilt+p.y+12, 17*(1-u/.35))
    }
    g.globalAlpha = reduced ? 1 : clamp(t * 2 - .85, 0, 1)
    sword(g, x, y, scale, angle)
    if (charged || (age < 61 && !reduced)) glint(g, x, y, 7)
  }
  if (age < 234 && (reduced || age >= 42)) {
    g.globalAlpha = Math.min(1, (234 - age) / 48, reduced ? 1 : (age - 42) / 10)
    g.scale(1 / z, 1 / z)
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 4
    g.strokeStyle = ink
    const y = -Math.max(99, 97 * z)
    const title = crownName() + (crown.blades === 3 ? '' : ' × ' + crown.blades)
    const hint = say('Click or J to fire  ·  Hold for a fan', '左键或 J 发射  ·  长按扇形齐射')
    g.font = '800 23px Barlow, "Microsoft YaHei", sans-serif'
    g.strokeText(title, 0, y - 22)
    g.fillStyle = gold
    g.fillText(title, 0, y - 22)
    g.font = '700 15px Barlow, "Microsoft YaHei", sans-serif'
    g.strokeText(hint, 0, y)
    g.fillStyle = white
    g.fillText(hint, 0, y)
  }
  g.restore()
}
