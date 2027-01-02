import type { Legend } from '../game/content'
import type { Side } from '../game/model'
import { colors, darks, lights, oval, rect, stamp, type Brush, type Pose } from './art'

// Shared materials tie the battlefield sprites to the masonry, regalia,
// avenue lights and spell effects. Blue / red bands always belong to the side.
export const materials = {
  phoenix: { d: '#8c2031', m: '#ee4623', h: '#ffb62c', a: '#fff269', soil: '#a6543d', road: '#c37840' },
  storm: { d: '#222869', m: '#395dc7', h: '#39caee', a: '#41ffda', soil: '#264367', road: '#386695' },
  grave: { d: '#38194d', m: '#7e3db8', h: '#cc91ff', a: '#61ffaf', soil: '#493056', road: '#755780' },
  frost: { d: '#294578', m: '#5199e4', h: '#a7e9ff', a: '#e9ffff', soil: '#719fbc', road: '#94c3de' },
} satisfies Record<Legend, object>
const ink = '#17142e'
const kit = (id: Legend, s: Side) => ({
  ...materials[id],
  '#': ink,
  w: '#ffffed',
  c: colors[s],
  b: darks[s],
  l: lights[s],
  g: '#ffe2a7',
})
type Kit = ReturnType<typeof kit>

// These materials also colour masonry and spells. Only the broad plates,
// wings and mantles of fighters are dyed. Keep the element's bright trim.
function battleKit(id:Legend,s:Side):Kit {
  const p=kit(id,s)
  if(id==='frost'||id==='storm'||id==='phoenix') {
    p.d=p.b
    p.m=p.c
    p.h=p.l
  }
  return p
}

const skull = [
  '...#######...',
  '..#wwwwwwg#..',
  '.#wwggggggg#.',
  '#wwggggggggg#',
  '#wg####g####g',
  '#gg#aa#ggaa#g',
  '.#gg##g#g##g#',
  '..#ggg###gg#.',
  '..##ggggggg#.',
  '...#g#g#g#g#.',
  '....#######..',
]
const crystal = [
  '.....#.....',
  '....#w#....',
  '....#wh#...',
  '...#wah#...',
  '..#wahhm#..',
  '..#wahhm#..',
  '.#waahhmm#.',
  '.#waahhmm#.',
  '#waaahhmmm#',
  '#aaahhdhhm#',
  '#ahhhmmmm#.',
  '#hhmmmmd#..',
  '.#mmddd#...',
  '..#####....',
]
const flame = [
  '......h....',
  '.....hh....',
  '....mhhm...',
  '...mhaam...',
  '..mhahhm.h.',
  '.mmhhahhmh.',
  '.mhhaahhhhm',
  'mhhawwahhhm',
  'mhhaawwahmd',
  '.mhhawwahmd',
  '.dmhaaaamd.',
  '..dmmhhmd..',
  '...ddddd...',
]
const bolt = [
  '.....##aaa#',
  '....#awaa#.',
  '...#awaa#..',
  '..#awaa#...',
  '.#awaaa###.',
  '#awwwwwaaa#',
  '#####awaa#.',
  '....#aaa#..',
  '...#aaa#...',
  '..#aa##....',
  '.#a##......',
]
const crests = { phoenix: flame, storm: bolt, grave: skull, frost: crystal }
// Shear crystal rows in pixel steps so their edges stay as crisp as the
// rest of the sprite at map zoom.
function shard(g: Brush, p: Kit, x: number, y: number, dx: number, h: number) {
  for (let i = 0; i < h; i++) {
    const row = crystal[Math.floor((i * crystal.length) / h)]
    stamp(g, [row], x - 5 + Math.round(dx * (1 - i / h)), y - h + i, p)
  }
}
function spark(g: Brush, p: Kit, x: number, y: number) {
  stamp(g, ['..a..', '..w..', 'awwwa', '..w..', '..a..'], x - 2, y - 2, p)
}

// Tapering feather fans use separate roots and tips. The arm bends, then
// the outer feathers trail on the reverse stroke, leaving the head fixed.
function plume(g: Brush, p: Kit, x: number, y: number, dx: number, dy: number, r: number) {
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  for (const edge of [true, false])
    for (let i = n; i >= 0; i--) {
      const k = i / n,
        w = Math.max(1, Math.round(r * (1 - k * k)))
      const u = Math.round(x + k * dx),
        v = Math.round(y + k * dy)
      if (edge) {
        rect(g, ink, u - w - 1, v - w - 1, 2 * w + 2, 2 * w + 2)
        continue
      }
      rect(g, p.m, u - w, v - w, w * 2, w * 2)
      rect(g, p.h, u - w, v - w, w + 1, w)
      rect(g, p.a, u - w, v - w, 1, w)
    }
}
function wing(g: Brush, p: Kit, fold: boolean, drop=fold?18:0) {
  for (let i = 3; i >= 0; i--) plume(g, p, -1, i, -23 + i * 2, drop - 18 + 5 * i, 3)
  stamp(
    g,
    [
      '...#######..',
      '..#ahhhaaa#.',
      '.#hhmhaaww#.',
      '#hmmhhahh#..',
      '#mdmhhhm#...',
      '.##mmmd#....',
      '...####.....',
    ],
    -9,
    -9,
    p,
  )
}

function sunwing(g: Brush, p: Kit, frame:number, cast: boolean) {
  const t=frame*Math.PI/4, up=Math.cos(t)>0
  const drop=Math.round((1-Math.cos(t))*11)
  g.translate(cast ? 2 : 0, -21+Math.round(Math.sin(t)*2))
  g.save()
  g.translate(7, 0)
  g.scale(-1, 1)
  wing(g, { ...p, m: p.d, h: p.m, a: p.h }, !up,drop)
  g.restore()
  for (let i = 0; i < 3; i++) plume(g, p, -6, i, -21 + i * 3, (i - 1) * 5 + 6 + Math.round(4*Math.sin(t-i)), 2)
  oval(g, ink, 1, 0, 12, 7)
  oval(g, p.m, 1, 0, 10, 6)
  oval(g, p.h, 5, -1, 7, 5)
  stamp(
    g,
    [
      '..h.....mhhhaaa...',
      '..hhhmhhhaawwwh...',
      '...maaaaaaaahhh#..',
      '....#hhhhhhaaaa##.',
      '...#mhhhaah######.',
      '..#mmhaaaa##w#gg##',
      '..#mhhhawwwwwgggg#',
      '.#mhaawwwww#######',
      '.#hhaawwww#.......',
      '.#haawwww#........',
      '#haawwaw#.........',
      '#haaaahh#.........',
      '.#hhhhh#..........',
    ],
    4,
    -14,
    p,
  )
  stamp(
    g,
    ['....######..', '..##lllccc#.', '.#lcccccbb#.', '#ccccbbbbb#.', '.#bbbbbb##..', '..######....'],
    2,
    -4,
    p,
  )
  wing(g, p, !up,drop)
  stamp(g, ['.#######.', '#llccccc#', '#ccwwccb#', '.#cwwcb#.', '..#ccb#..', '...###...'], -7, -5, p)
  if (cast) stamp(g, flame, 19, -9, p)
  spark(g, p, -23, up ? 3 : -5)
  spark(g, p, -14, up ? -13 : 7)
}

function ray(g: Brush, p: Kit, frame:number, cast: boolean) {
  const t=frame*Math.PI/4
  g.translate(cast?2:0,-21+Math.round(Math.sin(t)*2))
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(1, sign)
    // Swept metal delta wing, nacelles and a forked electric wake.
    const length = 15 + Math.round(3*Math.cos(t))
    for (const edge of [true, false])
      for (let j = length; j > 0; j--) {
        const left = -12 - Math.floor(j * 0.65),
          right = 16 - 2 * j
        if (edge) {
          rect(g, ink, left - 2, j - 1, right - left + 4, 3)
          continue
        }
        rect(g, p.m, left + 1, j, right - left - 1, 1)
        rect(g, p.d, left + 2, j, Math.max(0, right - left - 8), 1)
        rect(g, p.h, right - 3, j, 3, 1)
        rect(g, p.a, right - 1, j, 2, 1)
        if (j > 6) rect(g, p.a, left, j, 1, 1)
      }
    const y = 7+Math.round(Math.sin(t)*2)
    stamp(
      g,
      ['.......######...', '....###ahhhhh###', '..aawwwwwahhmmmd', 'aaaa###ahhhmmm##', '.......#######..'],
      -29,
      y - 2,
      p,
    )
    rect(g, ink, 6, 4, 15, 3)
    rect(g, p.a, 7, 5, 13, 1)
    g.restore()
  }
  stamp(
    g,
    [
      '.......##############.........',
      '....###aaaahhhhhhhhhh####.....',
      '...#hhhhhmmmmlllccccchhhh##...',
      '..#hdddmmmlcccwwwwccccmmhhh##.',
      '.#aaaaddmlccwwllllwwcccmmdha#.',
      '#wwwwaaadlcwllccccclwccmdhaaw#',
      '.#aaaadddlcwwccccccwccbmmdha#.',
      '..#mdddmmmccwwwwwwwccbbmmhh##.',
      '...#dddddmmmcccccccbmmmmm##...',
      '....####ddddmmmmmmmmd####.....',
      '........#############.........',
    ],
    -12,
    -5,
    p,
  )
  if (cast) stamp(g, bolt, 15, -6, p)
  else spark(g, p, 16+frame, 0)
}

function graveKnight(g: Brush, p: Kit, step: boolean, cast: boolean, frame:number, moving:boolean) {
  const phase=frame*Math.PI/4
  for (const x of [-13, -7, 7, 13]) {
    const shift = moving ? Math.round(4*Math.sin(phase+x*.36)) : 0
    rect(g, ink, x - 2 + shift, -11, 5, 11)
    rect(g, p.m, x - 1 + shift, -9, 3, 6)
    rect(g, p.a, x - 1 + shift, -3, 5, 2)
  }
  g.translate(step ? 1 : 0, step ? 1 : 0)
  oval(g, ink, 0, -11, 17, 8)
  oval(g, p.d, 0, -12, 15, 6)
  stamp(
    g,
    [
      '..aa...a..........',
      '..ahha.h...a......',
      '...hhmhh..hmh.....',
      '.a.mmmddmhmm##....',
      '..ahhmd##gggg##...',
      '...hm##gggggggg#..',
      '..#mm#gg####gggg#.',
      '.#dmd#gg#aa#ggggg#',
      '.#mdm#ggg##ggg##g#',
      '#dmdmd#ggggg###gg#',
      '#dmdmd##ggg#..###.',
      '#mddmdm#ggg#......',
      '#dmdmdmd###.......',
      '#mdmdmd#..........',
    ],
    8,
    -26,
    p,
  )
  for (let i = 0; i < 4; i++) rect(g, p.h, -10 + i * 3, -13, 2, 6 - (i % 2))
  stamp(
    g,
    [
      '###########',
      '#llccccccc#',
      '#ccccwcccb#',
      '#cccwwwcbb#',
      '#ccbbwbccb#',
      '.#bbbbbcb#.',
      '..#bbbbc#..',
      '...#####...',
    ],
    0,
    -14,
    p,
  )
  for (let i = 0; i < 3; i++) plume(g, p, -6, -22 + i * 2, -17 - i, i*4 + Math.round(3*Math.sin(phase-i*.65)), 3)
  oval(g, ink, -2, -20, 10, 7)
  oval(g, p.m, -2, -21, 8, 5)
  rect(g, p.a, -6, -21, 9, 2)
  stamp(g, skull, -6, -34, p)
  stamp(
    g,
    ['#.....#.....#', '#h#..#a#..#h#', '#hh##hah##hh#', '.#mmhhhhhmm#.', '.#hhhhahhhh#.', '..#########..'],
    -6,
    -39,
    p,
  )
  g.save()
  g.translate(cast ? 7 : 10, -21)
  if (cast) g.rotate(Math.PI / 2)
  rect(g, ink, -2, -21, 5, 28)
  rect(g, p.a, -1, -20, 2, 23)
  stamp(
    g,
    [
      '...########...',
      '..#hhhaaaaa###',
      '.#haawwwaaaaa#',
      '#haa#########.',
      '#aa#..........',
      '#a#...........',
      'a.............',
    ],
    -7,
    -22,
    p,
  )
  g.restore()
}

function frostGiant(g: Brush, p: Kit, step: boolean, cast: boolean, frame:number) {
  for (const sign of [-1, 1]) {
    const x = sign * (step ? 8 : 6)
    rect(g, ink, x - 5, -12, 10, 13)
    rect(g, p.m, x - 4, -10, 8, 9)
    rect(g, p.h, x - 4, -5, 9, 3)
    rect(g, p.a, x - 4, -5, 6, 1)
  }
  g.translate(cast ? 3 : 0, step ? 1 : 0)
  for (const i of [-2, -1, 0, 1, 2]) stamp(g, crystal, i * 6 - 5, -40 + 3 * Math.abs(i), p)
  oval(g, ink, 0, -20, 17, 14)
  oval(g, p.m, 0, -20, 15, 12)
  stamp(
    g,
    [
      '...###########...',
      '..#wwwaaaaahhh#..',
      '.#waahhhhhhhmmm#.',
      '.#ahhmmmmmmmmmd#.',
      '.#hhm###########.',
      '.#hm##aaa##aaa##.',
      '..#m##www##www##.',
      '..#mdddddmmdddd#.',
      '...#haaaaahhhm#..',
      '....#hahhahmm#...',
      '.....#hhhmmd#....',
      '......######.....',
    ],
    -7,
    -32,
    p,
  )
  stamp(
    g,
    [
      '###############',
      '#llccccccccccb#',
      '#cccccwwwcccbb#',
      '.#cccwwwwwcbb#.',
      '..#cccwwwcbb#..',
      '...#cccwcbb#...',
      '....#bbbbb#....',
      '.....#####.....',
    ],
    -7,
    -18,
    p,
  )
  for (const sign of [-1, 1]) {
    const x = sign * 14 + (cast && sign > 0 ? 5 : 0),
      y = cast && sign > 0 ? -20 : -12
    oval(g, ink, x, y - 5, 8, 10)
    oval(g, p.m, x, y - 5, 7, 8)
    stamp(g, crystal, x - 6, y - 20, p)
    stamp(
      g,
      [
        '..#########..',
        '.#waaaahhhm#.',
        '#waahhmmmmdm#',
        '#hhmmmmdddmd#',
        '#mmmmddddddd#',
        '#hhdhhdhhdhm#',
        '#hmdhmdhmdhm#',
        '.###########.',
      ],
      x - 6,
      y - 3,
      p,
    )
  }
  spark(g, p, -17, -27-frame)
  if(cast) {
    spark(g,p,25,-19)
    for(let j=0;j<3;j++)shard(g,p,11+j*7,1,3,6+((frame+3*j)%8))
  }
}

export function legendaryBody(g: Brush, id: string, s: Side, pose: Pose, frame=0) {
  if (id !== 'sunwing' && id !== 'stormRay' && id !== 'graveKnight' && id !== 'frostColossus') return false
  const step = pose === 'walk' || pose === 'cut' || pose === 'sprint'
  const cast = pose === 'lift' || pose === 'bash' || pose === 'cut'
  oval(g, '#1a132f66', 0, 0, 17, 4)
  if (id === 'sunwing') sunwing(g, battleKit('phoenix', s), frame, cast)
  else if (id === 'stormRay') ray(g, battleKit('storm', s), frame, cast)
  else if (id === 'graveKnight') graveKnight(g, battleKit('grave', s), step, cast,frame,pose==='walk'||pose==='stride')
  else frostGiant(g, battleKit('frost', s), step, cast,frame)
  return true
}

// The commander keeps weapons, armor and earned rank. Sigils sit above
// the helm and the back piece fans away from the swing arc.
export function legendMantle(g: Brush, id: Legend, s: Side, pose: Pose, hero: boolean) {
  const p = battleKit(id, s)
  const y = pose === 'walk' ? 1 : pose === 'lift' ? -1 : 0
  if (hero) {
    g.save()
    g.translate(-6, y - 10)
    if (id === 'phoenix') {
      wing(g, p, false)
      stamp(g, flame, -21, -23, p)
    } else if (id === 'grave') {
      for (let i = 0; i < 3; i++) plume(g, p, 1, i * 3, -18 + i * 3, -10 + i * 6, 3)
      stamp(g, skull, -21, -16, p)
    } else if (id === 'storm') {
      for (const i of [-1, 0, 1]) plume(g, p, -1, 0, -17 + 4 * i, -10 - 8 * i, 2)
      stamp(g, bolt, -22, -15, p)
    } else {
      shard(g, p, -2, 0, -18, 8)
      shard(g, p, -2, 0, -13, 17)
      shard(g, p, -1, 0, -4, 23)
    }
    g.restore()
    stamp(g, crests[id], -5, y - 42, p)
    spark(g, p, 10, y - 26)
  } else {
    const crest = {
      phoenix: ['..h..a.', '.hhaahm', 'mhahhm.', '.mmmd..'],
      storm: ['..aaaaa', '..ahh..', '..ahhh.', '.aa....'],
      grave: ['..hhhhh', '.hwhwhh', '.m#a#a#', '..mhmh.'],
      frost: ['....w..', '..wwahw', '.whahhm', '.hmmmd.'],
    }[id]
    stamp(g, crest, -7, y - 23, p)
    rect(g, p.d, -7, y - 19, 11, 2)
    rect(g, p.h, -6, y - 19, 9, 1)
    stamp(g, ['.######.', '#ahhhhm#', '#hmmmmd#', '.#dddc#.', '..#cbb#.', '...###..'], -10, y - 12, p)
  }
}

// Extra silhouettes grow behind the working door, preserving the firing
// port on towers. The larger capital also gets a hanging seal at the arch.
export function spires(g: Brush, id: Legend, s: Side, era: number, palace: boolean, small: boolean) {
  const p = kit(id, s)
  const height = palace ? 53 + era * 7 : small ? 32 : 40
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    const x = palace ? 35 + era * 3 : small ? 18 : 24
    rect(g, ink, x - 7, -height, 14, height + 1)
    rect(g, p.d, x - 6, -height + 1, 12, height - 1)
    rect(g, p.m, x, -height + 1, 5, height - 1)
    rect(g, p.h, x + 4, -height + 1, 1, height - 1)
    for (let i = 0; i < 3; i++) {
      rect(g, ink, x - 8, -height + 3 + 9 * i, 16, 5)
      rect(g, p.h, x - 7, -height + 4 + 9 * i, 14, 2)
      rect(g, p.a, x - 5, -height + 4 + 9 * i, 5, 1)
    }
    rect(g, p.h, x - 2, -height + 29, 4, height - 31)
    rect(g, p.a, x, -height + 29, 1, height - 31)
    if (id === 'frost') {
      for (const i of [-1, 1, 0]) shard(g, p, x + i * 4, -height + 5, i * 5, i ? 14 : palace ? 28 : 21)
    } else if (id === 'storm') {
      for (let i = 0; i < 3; i++) {
        oval(g, ink, x, -height - 3 * i, 8, 3)
        oval(g, p.h, x, -height - 3 * i, 7, 2)
        oval(g, p.a, x, -height - 3 * i, 6, 1)
      }
      stamp(g, bolt, x - 5, -height - 19, p)
      for (let i = 0; i < x; i++) rect(g, p.a, i, -height - 13 + (i % 8 < 4 ? i % 8 : 8 - (i % 8)), 2, 2)
    } else if (id === 'grave') {
      for (const i of [-1, 0, 1]) {
        const top = -height - (i ? 11 : 16)
        rect(g, ink, x + i * 5 - 2, top, 5, -height - top)
        rect(g, p.h, x + i * 5 - 1, top + 1, 2, -height - top)
        rect(g, p.a, x + i * 5 - 1, top - 2, 2, 3)
      }
      stamp(g, skull, x - 6, -height - 5, p)
    } else {
      for (let i = 0; i < 3; i++) plume(g, p, x - 2, -height + 5 + i * 3, 10, -19 + i * 4, 3)
      stamp(g, flame, x - 6, -height - 10, p)
    }
    g.restore()
  }
}

export function greatSeal(g: Brush, id: Legend, s: Side, era: number) {
  const p = kit(id, s),
    y = -39 - era * 5
  for (const sign of [-1, 1]) {
    g.save()
    g.scale(sign, 1)
    g.translate(-11, y)
    if (id === 'phoenix') wing(g, p, false)
    else if (id === 'frost') for (let i = 0; i < 3; i++) stamp(g, crystal, -5 - 5 * i, 2 - 4 * i, p)
    else if (id === 'grave') plume(g, p, 0, 6, -12, -18, 5)
    else for (let i = 0; i < 3; i++) rect(g, p.a, -17 + 3 * i, -4 + 5 * i, 17, 2)
    g.restore()
  }
  for (let i = 0; i < 4; i++) oval(g, [ink, p.a, p.m, p.d][i], 0, y, 17 - i * 2, 17 - i * 2)
  g.save()
  g.translate(0, y)
  g.scale(1.5, 1.5)
  stamp(g, crests[id], id === 'grave' ? -6 : -5, -6, p)
  g.restore()
}
