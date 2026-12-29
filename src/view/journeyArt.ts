import { Rectangle, Texture } from 'pixi.js'
import type { Traveller } from '../game/frontier'
import { canvas, oval, rect, stamp, random, type Brush } from './art'
import { horse, shaft } from './frontierPeople'

const ink = '#241d32', bone = '#fff6ce', amber = '#ffc74c', steel = '#a3bfd2'
const livery = [
  ['#88352a', '#dc651a', '#ffce46'],
  ['#243d95', '#3589fa', '#8cf4ff'],
  ['#592578', '#a448d9', '#f2a2ff'],
]

// Keep the road escort recognisable from across a fight. Aldric has the
// tall shield, Mara the horsehair crest. Free swords wear a travelling hood.
function trooper(g: Brush, role: Traveller['role'], colors: string[], frame: number, crest: boolean) {
  const [d, m, t] = colors
  const rider = role === 'rider', rover = role === 'wanderer', guard = role === 'guard'
  const p = { k: ink, w: bone, y: amber, s: steel, i: '#5d6590', f: '#ffc38a', d, m, t }
  const attack = frame === 5, recover = frame === 6, walk = frame < 4
  const lift = walk ? frame % 2 : 0
  if (rider) {
    horse(g, walk ? frame : 0, 0)
    g.translate(-2, -11)
    rect(g, ink, -7, -6, 13, 9)
    rect(g, m, -6, -5, 11, 7)
    rect(g, t, -6, 0, 11, 2)
  } else {
    oval(g, '#201b3488', 0, 0, 10, 3)
    for (const side of [-1, 1]) {
      const step = side * (walk ? [2, 0, -2, 0][frame] : attack ? 2 : 1)
      const toe = side * 2 + step
      const raised = lift && side === (frame === 1 ? 1 : -1) ? -2 : 0
      shaft(g, side * 2, -7, step, 5 + raised, p.i)
      rect(g, ink, toe - 1, -3 + raised, 5, 4)
      rect(g, p.s, toe, -2 + raised, 3, 1)
    }
  }
  g.translate(attack ? 2 : recover ? -1 : 0, (attack ? 1 : 0) - (rider ? 0 : lift))
  // A cut-away cloak and the long trailing scarf share the team colours.
  for (let i = 0; i < 10; i++) {
    const x = -5 - Math.floor(i * (walk || attack ? .84 : .48))
    const y = -15 + i
    rect(g, ink, x, y, -x, 3)
    rect(g, i === 9 ? t : d, x + 1, y, -x - 1, 1)
    if (i < 9) rect(g, m, x + 2, y, 2, 1)
  }
  if (rover || crest) {
    for (let i = 0; i < 16; i++) {
      const y = (rover ? -17 : -24) + Math.sin(i * .41 + lift * 2) * 1.5 + i * .19
      rect(g, ink, -i - 2, y - 1, 2, 5)
      rect(g, i < 12 ? m : d, -i - 2, y, 2, 3)
      rect(g, t, -i - 2, y, 2, 1)
    }
  }
  stamp(g, [
    '.kkkkkkkkkk.', 'kswwwwssissk', 'ksswwsssiiik', 'kiisyyssiiik',
    'kiissyssiiik', '.kddddddddk.', '.ktmmyymmmk.', '.kddmtmmddk.', '.kkkkkkkkkk.',
  ], -6, -14, p)
  if (rider) stamp(g, ['.kkkk.', 'kissik', 'kiiikk', 'kdddk.', 'kmmmk.', 'kssssk', 'kkkkkk'], -4, -8, p)
  const helmet = rover ? [
    '...kkkkkk...', '..kttttmmk..', '.ktmmmmmmtk.', 'ktmdddddddtk', 'kmdkkkkkkkkk',
    'kmdkfwkfkwk.', 'kmdkffkfkfk.', 'kdmdkkkkkkk.', '.ktttttttk..', '..kmmmmmk...',
  ] : [
    '....kkkk....', '..kkwyywkk..', '.kwwsyyssik.', 'kwsssyyssssk', 'ksiiiyyiiisk',
    'kyyyyyyyyyyk', 'kiskkwkkkwkk', 'kiskkfkfkfk.', '.kiskkkkkkk.', '..kkdttmdk..',
  ]
  stamp(g, helmet, -5, -23, p)
  if (crest || rider) stamp(g, ['..kkkkkk..', '.kttttmmk.', 'ktmmdddmk.', 'kmdkk..mk.', '.kk....kk.'], -7, -27, p)

  if (role==='warden') {
    stamp(g,['..kkkkkkk..','.ksswwsssk.','kwwwwwwwwwk','kkkkkkkkkkk'], -5,-21,p)
    if(!recover&&!attack)stamp(g,['kkk...', 'kmmtkk','kmmtmk','kkk...'],6,-26,p)
  }
  if (crest) {
    // Mara's feathered quiver hints at her mounted volley after enlistment.
    for(let i=0;i<3;i++){
      shaft(g,-6,-10,-5-i*2,-9+i*2,amber)
      stamp(g,['kk.', 'kwk','kss','.kk'],-13-i*2,-22+i*2,p)
    }
  }
  const reach = attack ? 10 : rover ? 9 : 6
  if (!rover) {
    // Brace a short spear, then lower it through the swing.
    const x = attack ? 27 : recover ? 6 : 11
    const y = attack ? (rider ? -5 : guard && !crest ? -13 : -10) : -29
    shaft(g, attack ? -1 : 4, attack ? -9 : -3, attack ? 28 : x - 4, attack ? y+9 : y + 3, '#db9056')
    if (attack) stamp(g, ['kkk...', 'kwwkk.', 'kssssk', 'kiikk.', 'kkk...'], x - 3, y - 2, p)
    else stamp(g, ['..k..', '.kwk.', '.kwsk', 'kwsik', 'kysik', '.kyk.'], x - 2, y - 4, p)
  } else {
    const dx = attack ? 15 : recover ? 0 : 9, dy = attack ? -2 : -15
    for (const edge of [true, false]) for (let i = 0; i <= 15; i++) {
      const x = reach + dx * i / 15, y = -10 + dy * i / 15
      if (edge) rect(g, ink, x - 2, y - 2, 5, 5)
      else {
        rect(g, p.s, x - 1, y - 1, 3, 3)
        rect(g, bone, x - 1, y - 1, attack ? 2 : 1, attack ? 1 : 2)
      }
    }
    shaft(g, reach - 3, -12, 6, 3, amber)
  }
  stamp(g, ['.kkk.', 'kyysk', 'kiisk', '.kkk.'], reach - 2, -12, p)
  if (rover) {
    stamp(g, ['.kkkkk.', 'kywwysk', 'ksssiik', 'kkddkk.', '.kisk..', '.kmmk..', '.kkkk..'], -8, -14, p)
  } else if (guard && !crest) {
    stamp(g, [
      '..kkkkkkk..', '.kyyyyyyyk.', 'kymmmmmddyk', 'kymwwwwmdyk', 'kymdwwmmdyk',
      'kymdwwmmdyk', 'kywwwwwwdyk', 'kymdwwmmdyk', 'kymdwwmmdyk', 'kymdwwmmdyk',
      '.kymwwmdyk.', '..kyymyyk..', '...kkykk...', '.....k.....',
    ], -10, -14, p)
  } else {
    oval(g, ink, -5, -9, 6, 6)
    oval(g, t, -5, -9, 5, 5)
    oval(g, d, -5, -9, 4, 4)
    oval(g, m, -5, -10, 3, 3)
    stamp(g, ['..w..', '.wyw.', 'wyyyw', '.wyw.', '..w..'], -7, -11, p)
  }
}

function gate() {
  const g = canvas(144, 116)
  g.translate(72, 87)
  const rand = random(9081)
  oval(g, '#26193351', 0, 1, 61, 19)
  oval(g, '#71664d', 0, -1, 57, 17)
  oval(g, '#ada081', 0, -4, 52, 14)
  for (let i = 0; i < 73; i++)
    rect(g, rand() > .5 ? '#7d795d' : '#d2c08e', rand() * 80 - 40, rand() * 17 - 11, 5, 2)
  // Broken portcullis. A few rusted teeth are still caught in the arch.
  for (let i = 0; i < 7; i++) {
    if (i === 4) continue
    const x = -16 + i * 5, h = [26, 23, 20, 15, 0, 17, 22][i]
    rect(g, ink, x, -46, 4, h)
    rect(g, '#925238', x + 1, -46, 2, h - 2)
    rect(g, ink, x + 1, -46 + h, 2, 2)
  }
  rect(g, ink, -17, -38, 35, 6)
  rect(g, '#815440', -17, -37, 35, 3)
  for (let i = -15; i < 18; i += 5) rect(g, '#d69250', i, -37, 2, 2)
  const block = (x: number, y: number, w: number, h: number) => {
    rect(g, '#302737', x - 1, y - 1, w + 2, h + 2)
    rect(g, '#595669', x, y, w, h)
    rect(g, '#8f9192', x, y, w - 3, h - 2)
    rect(g, '#dacfa8', x, y, w - 2, 2)
    rect(g, '#71727a', x + rand() * (w - 5), y + 3, 2, 1)
  }
  for (const s of [-1, 1]) {
    g.save()
    g.scale(s, 1)
    for (let i = 0; i < 3; i++) block(31 + i * 7, -14 + i * 3, 12, 12)
    for (let i = 0; i < 5; i++) block(17 + i % 2, -9 - i * 8, 16 - i % 2, 8)
    block(14, -37, 20, 6)
    block(14, -45, 14, 8)
    block(10, -49, 13, 9)
    if (s < 0) block(5, -54, 12, 9)
    block(3, -46, 10, 7)
    if (s > 0) {
      stamp(g, [
        'kkkkkkkkkkkk', 'ktyyyyyyyytk', 'kysbbbbbbsyk', 'kybsbssbsbyk', 'kybsyyysbbyk',
        'kybbsssbbbyk', '.kybyyybbyk.', '.kybbbbbyyk.', '..kyybbbyk..', '...kyyyyk...', '....kkkk....',
      ], 19, -29, { k: ink, t: '#bb784b', y: '#d3aa72', b: '#384b70', s: '#7299bb' })
    } else {
      shaft(g, 29, -23, -5, 9, '#465052')
      shaft(g, 24, -14, 2, 7, '#465052')
      oval(g, ink, 26, -8, 4, 4)
      oval(g, '#ac7747', 26, -8, 3, 3)
      oval(g, '#65606b', 26, -8, 2, 2)
    }
    block(14, -4, 23, 8)
    for (let i = 0; i < 9; i++) block(12 + rand() * 38, -4 + rand() * 11, 6 + rand() * 5, 6)
    for (let i = 0; i < 36; i++) {
      const x = i < 25 ? 16 + rand() * 12 : 28 + rand() * 20
      const y = i < 25 ? -48 + rand() * 8 + Math.max(0, i - 13) * 1.5 : 4 + rand() * 8
      oval(g, '#395627', x, y, 3, 2)
      rect(g, i % 2 ? '#7baf42' : '#a6c545', x - 1, y - 2, 3, 2)
    }
    g.restore()
  }
  // The worn blue pennon marks the one intact tower.
  shaft(g, -21, -44, -4, -35, '#b38450')
  oval(g, amber, -25, -79, 2, 2)
  for (let i = 0; i < 31; i++) {
    const y = -75 + Math.sin(i * .28) * 2
    const h = 17 - Math.max(0, i - 20) - (i % 7 === 0 ? 3 : 0)
    rect(g, '#314563', i - 24, y, 1, h + 2)
    rect(g, i < 9 || i > 20 ? '#7299bb' : '#4b73a9', i - 24, y + 1, 1, h)
    rect(g, '#b7d7cc', i - 24, y + 1, 1, 1)
  }
  stamp(g, ['....w....', 'w..www..w', 'wwwwwwwww', '.wwwwwww.', '.wwwwwww.', '.........', '.wwwwwww.'], -18, -69, { w: '#ffecbd' })
  const texture = Texture.from(g.canvas)
  texture.source.scaleMode = 'nearest'
  return texture
}

export function journeyAtlas() {
  const size = 64, cols = 12
  const g = canvas(size * cols, size * 9), source = Texture.from(g.canvas).source
  source.scaleMode = 'nearest'
  let n = 0
  function cell(paint: (g: Brush) => void, pivot = 48) {
    const x = n % cols * size, y = Math.floor(n++ / cols) * size
    g.save()
    g.translate(x + 32, y + pivot)
    paint(g)
    g.restore()
    return new Texture({ source, frame: new Rectangle(x, y, size, size) })
  }
  const frames = (role: Traveller['role'], colors: string[], crest = false) =>
    Array.from({ length: 7 }, (_, i) => cell(g => trooper(g, role, colors, i, crest)))
  const teams = livery.map(colors => ({
    guard: frames('guard', colors), mara: frames('guard', colors, true),
    warden: frames('warden', colors), rider: frames('rider', colors),
  }))
  const wanderers = [livery[0], ['#174949', '#168a72', amber], ['#781f45', '#e34b38', amber]]
    .map(colors => frames('wanderer', colors))
  const arc = cell(g => {
    for (let i = -20; i <= 20; i++) {
      const w = 1 - Math.abs(i) / 20
      const x = 7 - i * i / 38
      rect(g, amber, x - 5 * w, i, 1 + w * 6, 1)
      rect(g, bone, x - 2 * w, i, 1 + w * 4, 1)
    }
  }, 32)
  const pennant = cell(g => {
    shaft(g, -10, -23, -3, -21, '#cd884a')
    stamp(g, [
      '....kkkkkkkkkkkkkkk', '..kkyyyyyyyyyyyyyyk', '.kyyyyyyyyydyyydyyk', '..kywwwwyydwdddwykk',
      '...kyyywyydwwwwwdyk', '....kyyyyyyddwddyyk', '...kyyykyyyydwdyyyk', '..kyyyk.kyyyydyyyyk',
      '.kyykk...kkkyyyyyyk', 'kkkk........kkkkkkk',
    ], -30, -43, { k: ink, y: amber, w: bone, d: '#9a3820' })
  })
  const glint = cell(g => {
    oval(g, '#76c9ff33', 0, 0, 9, 9)
    stamp(g, ['...w...', '...w...', '..www..', 'wwwwwww', '..www..', '...w...', '...w...'], -3, -3, { w: '#cbf6ff' })
  })
  source.update()
  const bar = (color: string) => {
    const fill = canvas(1, 1)
    rect(fill, color, 0, 0, 1, 1)
    return Texture.from(fill.canvas)
  }
  return { teams, wanderers, arc, pennant, glint, gate: gate(), health: bar(amber), track: bar(ink) }
}
