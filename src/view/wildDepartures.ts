import { TILT, dist2, type Frame, type Side } from '../game/model'
import { visibility } from '../game/vision'
import { wildPlaces, wildReward, type WildPlace } from '../game/wilderness'
import { oval, rect, stamp, type Brush } from './art'

const ice = '#abfbff', white = '#f8ffff', blue = '#44c9ff'
const coat = { b: '#3066b9', c: blue, i: ice, w: white, e: '#132e62' }
// A howling profile in the light above the cave, separate from the
// mounted unit on the ground. One breath for each rider actually issued.
const howl = [
  '....w................wwb',
  '....wwi...i.........wiib',
  '....wiiw..ww......wwicb.',
  '....wciwwwiiwwwwwwwiib..',
  '....icciwwwwiiiiiiicb...',
  '....iciwiieewiccbbb..ib.',
  '...wiiwciiiiiib....wib..',
  '..wiwwcbiicccciiiwiib...',
  '.iiiwwciicccciwwwib.....',
  '...iwciiccccwiibb.......',
  '..iwiibiccwiibb.........',
  '.iwibciiciwib...........',
  'iwibbiicciwib...........',
  '..bciibciwib............',
  '..ciibbciib.............',
  '.ciib..ciib.............',
  '.ib...ciib..............',
  '.....cib................',
]

// The clan's carved fist rises above the square and strikes the earth.
const fist = [
  '......www..........',
  '..www.wiib.www.....',
  '..wiibwiibwiib.www.',
  '..wiibwiibwiibwiib.',
  '..biibbiibbiibbiib.',
  '..bbbbbbbbbbbbbbbb.',
  '.wiibbeeeeeeebbbbe.',
  '.wiiwwwwwwbbbeiiie.',
  '.wiiiiiiibbeiiiiie.',
  '..wiiiiibbeiiiiibe.',
  '...wiibbbeiiiiibe..',
  '....biiiiiiiibbe...',
  '....bwwwwwwwwwbe...',
  '....wbbbbbbbbbbe...',
  '....wiiibwibiiie...',
  '....beeeewbeeeeb...',
]
const fistShadow = fist.map(row => row.replace(/[^.]/g, '#'))
const wing = [
  '................www..',
  '............wwwiii...',
  '.........wwiiiiib....',
  '.......wwiiibbb...ww.',
  '.....wwiiib..wwiiii..',
  '...wwiiibwwiiiiiib...',
  '..wiiibiiiiibbb......',
  '.wiibiiiibb..wwii....',
  'wiibiiibwwiiiibb.....',
  'wibiiibiiibbb........',
  'wiiiibb....wiib......',
  'wiibbwwiiib..........',
  'iibbiibb.............',
]
const gold = '#ffc544', sun = '#ffffbf'
type Role = typeof wildReward[keyof typeof wildReward]
type Call = { place: WildPlace; role: Role; slot: number; at: number; dir: number }

function salute(g: Brush, call: Call, t: number, x: number, y: number) {
  const { role, dir, place } = call
  const stars = place.kind === 'caldera', drake = role === 'fireDrake'
  const ink = stars ? '#ce74ff' : drake ? '#ff7028' : blue
  const glow = drake ? gold : ice
  const arc = Math.sin(Math.PI * t)
  g.globalAlpha = Math.min(1, 3 * (1 - t))
  // Glints follow the soldier even if it turns or joins a passing column.
  for (const side of [-1,1]) {
    const edge = x + side * (16 + 17 * t)
    rect(g, ink, edge - 3, y, 7, 4)
    rect(g, sun, edge, y - 3, 2, 9)
    for (let i = 0; i < 7; i++) {
      const a = i * 4.2, r = t * (29 + (i % 4) * 13)
      const u = x + side * r, v = y - (16 + i * 3) * arc + r * .29 * Math.sin(a)
      rect(g, i % 2 ? glow : ink, u - 2, v - 2, 4, 4)
    }
  }
  g.save()
  g.globalAlpha = .94 * Math.min(1, 5 * t, 3 * (1 - t))
  g.translate(Math.round(x), Math.round(y))
  if (drake) {
    g.translate(0, -39 - Math.round(54 * Math.sqrt(t)))
    for (const side of [-1,1]) {
      g.save()
      g.scale(side * 2, 2)
      g.rotate(.49 - arc * .71)
      stamp(g, wing, 2, -8, { w: sun, i: stars ? '#ffbcfa' : gold, b: ink })
      g.restore()
    }
  } else if (role === 'giant') {
    const rise = Math.sin(Math.PI * Math.min(1, t * 1.44))
    g.translate(dir * 27, Math.round(-12 - 57 * rise))
    if (t < .7) {
      g.scale(dir * 2.5, 2.5)
      for (const side of [-1,1]) {
        stamp(g, fistShadow, -10 + side, -16, { '#': '#31182f' })
        stamp(g, fistShadow, -10, -16 + side, { '#': '#31182f' })
      }
      stamp(g, fist, -10, -16, { w: sun, i: gold, b: '#bc4d2a', e: '#5b273a' })
    } else {
      for (let i = 0; i < 18; i++) {
        const r = (t - .7) * 205
        rect(g, i % 3 ? gold : sun, Math.cos(i * 2.4) * r, Math.sin(i * 2.4) * r * .5, 7, 4)
      }
    }
  } else {
    // A rolling sun wheel with a tail of exhaust above each motor raider.
    g.translate(dir * Math.round(49 * t), Math.round(-24 - 35 * arc))
    g.scale(dir, 1)
    for (let i = 0; i < 3; i++) rect(g, i === 1 ? sun : gold, -28 - (i === 1 ? 20 : 9), (i-1)*7, 28, 3)
    g.rotate(t * 8)
    oval(g, '#49203c', 0, 0, 17, 17)
    oval(g, gold, 0, 0, 15, 15)
    oval(g, '#234895', 0, 0, 11, 11)
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3)
      rect(g, sun, -1, -14, 3, 14)
    }
    oval(g, gold, 0, 0, 5, 5)
  }
  g.restore()
}

export class WildDepartures {
  private calls: Call[] = []

  lit(slot: number) { return this.calls.some(call => call.slot === slot) }

  accept(f: Frame, prev: Frame | undefined, s: Side) {
    const state = f.basin?.wilderness
    if (!state || !f.soloGrowth || !prev?.basin?.wilderness || prev.round !== f.round ||
        prev.basin.worldSeed !== f.basin?.worldSeed || prev.basin.borderlands !== f.basin?.borderlands ||
        f.tick < prev.tick || f.tick - prev.tick > 90) {
      this.calls = []
      return
    }
    this.calls = this.calls.filter(({ at, slot, role }) => {
      const u = f.armies[s][slot]
      return f.tick - at < 32 && u?.hp && u.kind === role
    })
    if (s !== 0 || f.tick - prev.tick > 12) return
    const places = wildPlaces(f.basin)
    for (const [i, d] of state.entries()) {
      const place = places[i], before = prev.basin.wilderness[i]
      if (d.owner !== s || !place || place.kind === 'cache' || place.kind === 'spring' || !before || d.trained <= before.trained ||
          (before.owner !== s && d.at <= prev.tick)) continue
      const role = wildReward[place.kind]
      // The count changes on the actual departure, including a delayed
      // one if the army was full. Never animate a scheduled arrival.
      let slot = -1, nearest = 150 ** 2
      f.armies[s].forEach((u, k) => {
        if (!u.hp || u.kind !== role || prev.armies[s][k]?.hp || prev.heroes[s].slot === k) return
        const distance = dist2(place, u)
        if (distance < nearest) { nearest = distance; slot = k }
      })
      if (slot < 0) continue
      const dir = Math.sign(f.armies[s][slot].x - place.x) || (d.trained % 2 ? 1 : -1)
      this.calls.push({ place, role, slot, at: f.tick, dir })
    }
  }

  draw(g: Brush, f: Frame, s: Side, quiet: boolean) {
    for (const call of this.calls) {
      const { place: den, role, slot, at, dir } = call
      const u = f.armies[s][slot], age = f.tick - at
      if (age < 0 || age >= 32 || !u?.hp || u.kind !== role ||
          visibility(f, s, u) !== 2 || visibility(f, s, den) !== 2) continue
      const x = den.x, y = den.y * TILT, t = age / 32
      g.save()
      if (role !== 'wolfRider') {
        if (quiet) {
          rect(g, gold, u.x - 15, u.y * TILT + 3, 30, 3)
        } else {
          salute(g, call, t, u.x, u.y * TILT)
        }
        g.restore()
        continue
      }
      // The feedback canvas sits above the sprites. Leave the rider
      // clear as they pass the cave eyes and the first puff of dust.
      g.beginPath()
      g.rect(x - 250, y - 280, 500, 540)
      g.rect(u.x - 18, u.y * TILT - 37, 36, 39)
      g.clip('evenodd')
      g.globalAlpha = Math.min(1, (1 - t) * 2)
      oval(g, '#64daff60', x, y - 16, 24, 15)
      for (const eye of [-1, 1]) {
        rect(g, blue, x + eye * 9 - 5, y - 20, 10, 7)
        rect(g, white, x + eye * 9 - 4, y - 19, 8, 4)
        rect(g, ice, u.x + eye * 10 - 4, u.y * TILT + 3, 8, 2)
      }
      if (!quiet) {
        const lift = Math.sqrt(t)
        const sky = y - 31 - 69 * lift, nose = x + dir * (3 + 22 * t)
        for (let i = 0; i < 10; i++) {
          const a = i * 2.4, r = lift * (23 + i * 3)
          rect(g, i % 2 ? ice : blue, x + r * Math.cos(a), y - 6 - t * 22 + r * .45 * Math.sin(a), 4, 3)
        }
        if (visibility(f, s, { x: nose, y: sky / TILT }) === 2) {
          g.globalAlpha = .86 * Math.sin(Math.PI * lift)
          oval(g, '#40cfff55', nose, sky - 6, 25, 17)
          g.translate(Math.round(nose), Math.round(sky))
          g.scale(dir * 2, 2)
          stamp(g, howl, -11, -11, coat)
        }
      }
      g.restore()
    }
  }
}
