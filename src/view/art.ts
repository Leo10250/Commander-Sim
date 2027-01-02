import { Rectangle, Texture } from 'pixi.js'
import type { Side } from '../game/model'

export function canvas(w: number, h: number, options?:CanvasRenderingContext2DSettings): Brush {
  const sheet = document.createElement('canvas')
  sheet.width = Math.round(w)
  sheet.height = Math.round(h)
  const g = sheet.getContext('2d',options)!
  g.imageSmoothingEnabled = false
  return g
}

export type Brush = CanvasRenderingContext2D & { palette?: Readonly<Record<string,string>> }
export type FillBrush = Pick<Brush, 'fillStyle' | 'fillRect' | 'palette'>

// Bake small, reusable lights in software. First-time GPU gradient
// compilation can otherwise stall the whole viewport during a fight.
export function glowTile(radius:number,inner:number,stops:[number,string][]):Brush {
  const sheet=document.createElement('canvas')
  sheet.width=sheet.height=radius*2
  const g=sheet.getContext('2d',{willReadFrequently:true})!
  const light=g.createRadialGradient(radius,radius,inner,radius,radius,radius)
  for(const [offset,color] of stops)light.addColorStop(offset,color)
  g.fillStyle=light
  g.fillRect(0,0,sheet.width,sheet.height)
  return g
}

export function rect(g: FillBrush, c: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = g.palette?.[c] ?? c
  g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

export function oval(g: FillBrush, c: string, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = g.palette?.[c] ?? c
  for (let i = -Math.floor(ry); i <= ry; i++) {
    const d = Math.round(rx * Math.sqrt(Math.max(0, 1 - (i / ry) ** 2)))
    g.fillRect(Math.round(x) - d, Math.round(y) + i, 2 * d + 1, 1)
  }
}

export function stamp(g: Brush, rows: string[], x: number, y: number, colors: Record<string, string>) {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    for (let j = 0; j < row.length; ) {
      const key = row[j],
        first = j++
      while (row[j] === key) j++
      if (colors[key]) rect(g, colors[key], x + first, y + i, j - first, 1)
    }
  }
}

export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

export const colors = ['#3679ff', '#f5483d']
export const lights = ['#89e5ff', '#ffae63']
export const darks = ['#193899', '#a2263b']
export type Cloth = { main: string; shade: string; highlight: string }

export function guardEmblem(g: Brush, color: string, shadow: string) {
  stamp(g, [
    '.###########.',
    '#ggggggggggg#',
    '#gbbbbbbbbbg#',
    '#gbwcwwwcwbg#',
    '#gbwwwwwwwbg#',
    '#gbwwcwcwwbg#',
    '#gbwwwwwwwbg#',
    '#gbwwbbbwwbg#',
    '.#bwwbbbwwb#.',
    '..#ccccccc#..',
    '...#ggggg#...',
    '....##g##....',
    '......#......',
  ], 0, 0, { '#': '#171631', g: '#ffc44c', w: '#fff9dc', c: color, b: shadow })
}

const steel = {
  '#': '#15172c',
  d: '#596688',
  m: '#9aacc8',
  h: '#dce6ed',
  w: '#ffffec',
  g: '#ffcd49',
  b: '#813d23',
}
const helm = [
  '..#########..',
  '.#wwwhhhmmm#.',
  '#whhhhhmmddd#',
  '#hhhhhmmdddd#',
  '#mmmmmmmmmmm#',
  '#ccccccccccc#',
  '#hhm#########',
  '.#hd##w##w##.',
  '.#md#######..',
  '..########...',
]
const body = [
  '..#hhm#ccc#mm#.',
  '.#hhmd#cgcmmd#.',
  '.#mmd#scgcs###.',
  '..###ccbgb#....',
  '...#d#sscs#....',
  '..#bb######....',
]
const cape = [
  '.......##cc#',
  '.....#llcsc#',
  '...#lllccss#',
  '..#llcccss#.',
  '.#cccscss#..',
  '#gcssssc#...',
  '.#gggss#....',
  '...####.....',
]
const crest = ['..########..', '.#llcccccc#.', '#ccc##ssssc#', '#sc#..####g#', '#s#.........']
const shield = [
  '.#######.',
  '#ggggggg#',
  '#glccscg#',
  '#gccgcsg#',
  '#gcgggsg#',
  '#gscgssg#',
  '.#gsssg#.',
  '..#ggg#..',
  '...###...',
]
const sword = [
  '....#....',
  '...#w#...',
  '...#wm#..',
  '...#wm#..',
  '...#wh#..',
  '...#wh#..',
  '...#hm#..',
  '...#hm#..',
  '...#hm#..',
  '.##mmm##.',
  '#ggggggg#',
  '.###b###.',
  '...#b#...',
  '...#g#...',
  '....#....',
]
const axe = [
  '...###......',
  '..#ggg#..##.',
  '.##mmm###wh#',
  '#wwhhmmhhwh#',
  '.##hmmdmmmh#',
  '..#gbg###hd#',
  '...#b#...##.',
  '...#b#......',
  '...#b#......',
  '...#g#......',
  '...#b#......',
  '...#b#......',
  '...#b#......',
  '...#g#......',
  '....#.......',
]
const cudgel = [
  '..####...',
  '.#wwmm#..',
  '#whhhmd#.',
  '#hhmmdd#.',
  '.#mmdd#..',
  '..#bb#...',
  '...#g#...',
  '...#b#...',
  '...#b#...',
  '...#g#...',
  '...#b#...',
  '...#b#...',
  '...###...',
]

// Forge tiers share the same metals on helmets, mounts and weapons. The
// silhouette changes too, so the upgrade survives dusk and a damage tint.
export const forged = (tier: number) => tier > 1
  ? { '#': '#191731', w: '#ffffd6', h: '#ffea71', m: '#ffac23', d: '#af4526', a: '#fff9a5' }
  : { '#': '#191731', w: '#ffffff', h: '#caffff', m: '#89bfdb', d: '#475a80', a: '#53ecff' }

function blade(g: Brush, tier: number, broad: boolean) {
  const p = forged(tier)
  rect(g, p['#'], -2, -12, 5, 14)
  rect(g, p.d, -1, -11, 3, 12)
  if (broad) {
    stamp(g, [
      '..........##.',
      '..#####..#w#.',
      '.#hhmm###hw#.',
      '#whmmmdmmhw#.',
      '#wmm#ahmmhw#.',
      '.#dmmd#mmhw#.',
      '..####.#mhw#.',
      '........#hw#.',
      '.........#w#.',
      '..........##.',
    ], -5, -16, p)
    if (tier > 1) stamp(g, ['##....', '#w####', '#whhmm', '#whmmd', '#whmd#', '#whm#.', '#wm#..', '###...'], -8, -16, p)
    return
  }
  const length = tier > 1 ? 21 : 17
  for (let i = 0; i < length - 4; i++) {
    const r = Math.min(tier > 1 ? 3 : 2, Math.round(i / 2))
    const y = i - length
    rect(g, p['#'], -r - 1, y, 2 * r + 3, 1)
    rect(g, p.w, -r, y, r + 1, 1)
    if (r) rect(g, p.m, 1, y, r, 1)
    if (i > 4) rect(g, p.d, 0, y, 1, 1)
  }
  stamp(g, ['##.......##', '#h#######h#', '#mhhhwmhhm#', '.##mmahmd#.', '...##d##...'], -5, -7, p)
}

// Bake cloth motion into the same poses as the feet. The top edge stays
// pinned to the shoulder, even when a charge carries the train horizontal.
function mantle(g: Brush, side: Side, rank: number, pose: Pose) {
  const fast = pose === 'sprint' || pose === 'cut'
  const width = (rank === 1 ? 17 : rank === 2 ? 20 : 23) + (fast ? 2 : 0)
  const wave = pose === 'walk' ? 1.7 : pose === 'stride' ? 3.5 : fast ? 5 : 0
  const base = colors[side], fold = darks[side], lip = lights[side]
  for (let i = 0; i < width; i++) {
    const f = i / width, x = -4 - i
    const ripple = Math.sin(f * 7 - wave)
    const y = Math.round(-12 + f * (fast ? -1 : 5) + ripple * f * 3)
    const h = Math.round(12 - f * 4 + (rank === 3 ? 2 : 0))
    rect(g, steel['#'], x, y, 1, h)
    if (i === width - 1) continue
    rect(g, fold, x, y + 1, 1, h - 2)
    rect(g, base, x, y + 1, 1, h - 5 + Math.round(ripple))
    rect(g, lip, x, y + 1, 1, 1)
    if (rank > 1) rect(g, colors[side], x, y + h - 5, 1, 2)
    rect(g, rank > 1 ? steel.g : lights[side], x, y + h - 3, 1, rank === 3 ? 2 : 1)
  }
}
export const POSES = [
  'idle',
  'walk',
  'stride',
  'cut',
  'follow',
  'lift',
  'guard',
  'recoil',
  'sprint',
  'bash',
] as const
export type Pose = (typeof POSES)[number]
const CELL = 48
// Rotate one solid pixel weapon at the grip. Keeping the highlight in a
// single image avoids gaps between adjacent pixels on a diagonal swing.
const starters=new Map<string, HTMLCanvasElement>()
function starter(g:Brush, gear:string, side:Side) {
  const key=gear+(g.palette?.[colors[side]]??colors[side])+(g.palette?.[lights[side]]??lights[side])
  let sheet=starters.get(key)
  if(!sheet){
    const a=canvas(32,34)
    a.palette=g.palette
    a.translate(16,26)
    const p={...steel,c:colors[side],l:lights[side]}
    if(gear==='spear'||gear==='hammer'){
      rect(a,p['#'],-2,-18,4,25)
      rect(a,p.b,-1,-17,2,23)
      rect(a,p.g,-1,-12,2,2)
      if(gear==='hammer')stamp(a,[
        '####.......####','#whh#######hhm#','#whhmmmmmmdmmd#','#whmccclcccmdm#',
        '#whmccgygccmdm#','#whmccclcccmdm#','#whmmddddddmdd#','#hmm#######mdd#','####.......####',
      ],-8,-20,{...p,y:p.w})
      else {
        stamp(a,['...#...','..#w#..','..#wh#..','.#whm#.','#wwhmd#','#whhmd#','.##m##.','..#g#..'],-3,-24,p)
        stamp(a,['######...','#llcc###.','#ccclllc#','######...'],0,-16,p)
      }
    }else if(gear==='axes')stamp(a,axe,-4,-13,p)
    else if(gear==='greatsword'){
      stamp(a,['....#....','...#w#...','..#whm#..','.#wwhmd#.'], -4,-24,p)
      rect(a,p['#'],-3,-20,7,16)
      rect(a,p.m,-2,-20,5,15)
      rect(a,p.d,1,-20,2,15)
      rect(a,p.w,-2,-20,1,15)
      rect(a,p.h,-1,-20,1,13)
      rect(a,p.l,0,-13,1,6)
      stamp(a,['#....###....#','#g###gwg###g#','.##ggglggg##.','...###b###...','.....#b#.....','.....#b#.....','.....#g#.....'], -6,-6,p)
    }else stamp(a,sword,-4,-13,p)
    sheet=a.canvas
    starters.set(key,sheet)
  }
  g.drawImage(sheet,-16,-26)
}

export function drawKnight(
  g: Brush,
  side: Side,
  hero: boolean,
  pose: Pose,
  glint = false,
  axeman = false,
  gear = '',
  wild = false,
  era= -1,
  rank = -1,
  issue = 0,
  custom?: (g: Brush) => void,
) {
  const c = colors[side],
    s = darks[side],
    l = lights[side]
  const p = { ...steel, c, s, l }
  const magic = ['healer','tempest', 'mage', 'wizard', 'caller','shaman','siegeMage','priest','medic'].includes(gear)
  const bow = ['archer', 'horseBow', 'bow','fireBow','orcHunter'].includes(gear)
  const pole = ['pike', 'spear', 'hunter','thrower','drakeGuard','drakeKnight','alienGuard'].includes(gear)
  const hammer = ['hammer', 'builder','demolisher'].includes(gear)
  const gun=['gunner','laser','rifle'].includes(gear)
  const green = [
    'orc','thrower',
    'wolfRider','orcHunter','shaman','demolisher','furyAxe',
    'zombie',
    'chief',
    'invader',
    'troll',
    'titan',
    'giant',
    'overlord',
    'colossus',
  ].includes(gear)
  const barbarian = ['warrior', 'hunter', 'axe', 'raider', 'guard'].includes(gear)
  if (wild) Object.assign(p, { c: '#c576e7', s: '#683f88', l: '#f5baff' })
  if (magic) Object.assign(p, { m: gear === 'healer' ? '#fffad4' : '#945cce', h: '#f7d3ff', d: '#713894' })
  if (barbarian) Object.assign(p, { m: '#986043', h: '#d8a165', w: '#fee2a4', d: '#6c453f' })
  if (era>=0 && era<2 && !green && !magic && !barbarian) {
    Object.assign(p,{m:era?'#985839':'#85523a',d:'#724332',h:era?'#da9550':'#d7ad7e',w:'#ffebc3'})
  }
  if (green) Object.assign(p, { m: '#81aa45', h: '#a0ce55', d: '#4d753c', w: '#fcffa3' })
  if (hero && rank >= 2)
    Object.assign(p, { h: '#ffdb60', w: '#ffffcf', d: '#97432b', m: '#f39724' })
  if (glint) Object.assign(p, { c: '#fff5b4', s: '#ffd47d', m: '#fff', d: '#ffcb68', h: '#fff', l: '#fff' })
  const leg = pose === 'stride' || pose === 'sprint' ? 2 : pose === 'walk' ? -1 : 0
  const lift = pose === 'lift'
  oval(g, '#17212858', 0, 0, 9, 2.6)
  rect(g, p['#'], -5 - leg, -4, 5, 5)
  rect(g, p['#'], 1 + leg, -4, 5, 5)
  rect(g, p.b, -4 - leg, -3, 3, 2)
  rect(g, p.b, 2 + leg, -3, 3, 2)
  g.save()
  const attack = pose === 'cut' || pose === 'bash'
  const lean = attack || pose === 'sprint' ? 2 : pose === 'recoil' ? -2 : 0
  g.translate(lean, pose === 'walk' || pose === 'guard' ? 1 : lift ? -1 : 0)
  if (hero && rank > 0) mantle(g, side, rank, pose)
  else if (hero && rank < 0) stamp(g, cape, -14 - (pose === 'sprint' ? 2 : 0), -10, p)
  g.save()
  // Bows and firearms stay level during wind-up. Use the same poses in the
  // atlas for those weapons, but draw a taut string or a shouldered stock.
  if (bow && custom) g.translate(lift ? 12 : 10, lift ? -10 : -9)
  else if (bow || gun) g.translate(lift ? 8 : pose === 'follow' ? 4 : 6, lift ? -9 : -7)
  else g.translate(lift ? 0 : 6, lift ? -14 : -7)
  const starterBlade=hero&&!custom&&!issue&&['sword','greatsword','axes','spear','hammer'].includes(gear)
  const rotation = starterBlade && gear==='spear' && (lift || attack || pose==='follow')
    ? (lift ? .93 : attack ? Math.PI*.5 : 1.28)
    : starterBlade && gear==='hammer' && lift ? -.95 : lift
    ? -0.6
    : pose === 'cut'
      ? 1.48
      : pose === 'follow'
        ? 1.94
        : pose === 'guard'
          ? 0.2
          : pose === 'sprint'
            ? 1.17
            : pose === 'walk'
              ? 0.4
              : 0.64
  g.rotate(rotation)
  const metal = issue ? forged(issue) : undefined
  if (custom) {
    if (bow) {
      g.rotate(-rotation)
      rect(g,p['#'],-7,-1,7,4)
      rect(g,p.c,-6,0,6,2)
    }
    g.scale(.84,.84)
    custom(g)
  } else if (starterBlade) starter(g,gear,side)
  else if (bow) {
    g.rotate(-rotation)
    g.translate(4, 1)
    const loosed=pose==='follow'||pose==='cut'
    for (let n = -10; n <= 10; n++) {
      const x = 4 - Math.round((n * n) / 17)
      const pull = lift ? 8-Math.round(Math.abs(n)*.8) : 0
      rect(g,p['#'],-2-pull,n,2,1)
      rect(g, p['#'], x - 1, n, 4, 1)
      rect(g, metal?.m ?? p.g, x, n, 2, 1)
      if (metal) rect(g, metal.w, x, n, 1, 1)
    }
    if (metal) {
      for (const sign of [-1, 1]) {
        g.save()
        g.scale(1, sign)
        stamp(g, ['.#####..', '#whhm#..', '##mhd##.', '..#mhd#.', '...#ad#.', '....###.'], -4, -13, metal)
        if (issue > 1) stamp(g, ['......#', '....#w#', '..##wh#', '#hwhm#.', '####...'], 2, -11, metal)
        g.restore()
      }
    }
    if(!loosed) {
      const pull=lift?5:0
      rect(g,p['#'],-5-pull,-2,19,3)
      rect(g,p.w,-5-pull,-1,18,1)
      stamp(g,['.#...','.#w#.','#www#','.#w#.','.#...'],12-pull,-3,p)
    }
  } else if (magic || pole || hammer) {
    if (gear!=='thrower'||(pose!=='cut'&&pose!=='follow')) {
      rect(g, p['#'], -2, -17, 4, 22)
      rect(g, '#c58049', -1, -16, 2, 20)
      if (pole && metal) {
        stamp(g, ['...#...', '..#w#..', '.#whm#.', '.#whm#.', '#wwhmd#', '#whhmd#', '#hmdmd#', '.#mmd#.', '..###..'], -3, -22, metal)
        if (issue > 1) stamp(g, ['#.......#', '#h#...#h#', '#wh###hm#', '.#hhahm#.', '..#mdm#..', '...###...'], -4, -18, metal)
      } else if (pole) stamp(g, ['..#..', '.#w#.', '.#wh#', '#whh#', '#mdm#', '.#g#.'], -2, -21, p)
    }
    if (hammer && metal)
      stamp(g, ['.###.....###.', '#whh#####whh#', '#hmmhhhhhmmh#', '#mddmawamddm#', '#mmdmmmmmddm#', '#hmd#####hmd#', '.###.....###.'], -6, -17, metal)
    else if (hammer) stamp(g, ['#########', '#mhhmmmd#', '#mgcccgd#', '#ddddddd#', '#########'], -5, -15, p)
    if (magic) {
      oval(g, p['#'], 0, -14, 4, 4)
      oval(g, p.g, 0, -14, 3, 3)
      rect(g, gear === 'healer' ? '#aaffca' : '#fdf1ff', -1, -17, 3, 6)
      if (metal) {
        stamp(g, ['....#....', '...#w#...', '..#whm#..', '.#whamd#.', '..#mhd#..', '.#.###.#.', '#h#...#m#', '#wh###hm#', '.#hhahm#.', '..#mdm#..', '...###...'], -4, -21, metal)
        if (issue > 1) for (const x of [-6, 6]) stamp(g, ['.#.', '#w#', '#m#', '.#.'], x - 1, -19, metal)
      }
    }
  } else if (gun) {
    g.rotate(-rotation)
    rect(g, p['#'], -1, -3, 21, 5)
    rect(g, p.h, 2, -2, 17, 2)
    rect(g, p.b, 0, 0, 9, 3)
    if(gear==='laser')rect(g,'#4affe9',3,-2,16,2)
    if(gear==='gunner')rect(g,'#58657e',1,-3,17,3)
    if (metal) {
      stamp(g, ['..#####', '##whhm#', '#hhmdd#', '#mmd###', '#dd#...'], 6, -6, metal)
      stamp(g, ['.#####.', '#whhmd#', '#hhm###', '#mdmaw#', '#mdm###', '#ddmdd#', '.#####.'], 14, -4, metal)
      if (issue > 1) rect(g, metal.h, 4, 1, 12, 2)
    }
  } else {
    if (gear === 'greatsword') g.scale(1.31, 1.38)
    if (gear === 'spellblade') rect(g,'#d16efa',-3,-15,6,12)
    if(gear==='veilKnife')g.scale(1,.71)
    const weapon = gear === 'warrior' && era === 0 ? cudgel :
      axeman || gear === 'axes' || green || (gear === 'warrior' && era < 0) ? axe : sword
    if (metal) blade(g, issue, weapon === axe)
    else stamp(g, weapon, -4, -13, p)
  }
  rect(g, p['#'], -2, -1, 5, 4)
  rect(g, p.m, -1, -1, 3, 3)
  g.restore()
  stamp(g, body, -8, -9, p)
  stamp(g, helm, -6, -18, axeman ? { ...p, w: p.g, m: p.c, d: p.s, h: p.l } : p)
  if (barbarian || (era===0 && !green && !wild)) {
    // A bare brow and cloth headband make an untrained recruit recognizable
    // beside a newly issued leather cap or steel helm in the same file.
    stamp(g,[
      '..#########..',
      '.#bggbbbbbb#.',
      '#bgbbbbbbdd#.',
      '#bbbbdddddbb#',
      '#lcccccccccc#',
      '#csccccccccc#',
      '#bbwhhhhhhhd#',
      '.#bhh#hhh#h#.',
      '.#dhhhhhhh#..',
      '..########...',
    ],-6,-18,p)
  }
  if (bow || magic || gun) {
    const hood = magic ? (gear === 'healer' ? p.w : '#bd85f4') : p.c
    rect(g, p['#'], -7, -18, 14, 5)
    rect(g, hood, -6, -18, 12, 4)
    rect(g, hood, -4, -20, 8, 3)
    if (magic) {
      rect(g, hood, -2, -23, 5, 4)
      rect(g, p.g, -6, -15, 13, 2)
    } else {
      rect(g, p.l, -6, -19, 5, 2)
      rect(g, p.s, -7, -14, 3, 6)
    }
  }
  if (green) {
    rect(g, p.m, -5, -14, 11, 6)
    rect(g, p['#'], 0, -13, 6, 3)
    rect(g, p.g, 2, -13, 2, 2)
    if (gear !== 'zombie') for (const x of [-7, 5]) rect(g, p.w, x, -20, 2, 5)
    rect(g, p.w, 4, -11, 2, 3)
  }
  if (gear === 'builder') {
    rect(g, p.g, -7, -16, 16, 3)
    rect(g, '#cd7932', -5, -19, 10, 4)
  }
  if (hero && rank !== 0) {
    stamp(g, crest, -10, -21, p)
    rect(g, p.g, -5, -13, 11, 1)
  }
  const up = pose === 'guard' || pose === 'bash'
  if (gear === 'axes' && custom) {
    g.save()
    g.translate(-6,-5)
    g.rotate(-.64)
    custom(g)
    g.restore()
  } else if (gear === 'axes' && starterBlade) {
    g.save()
    g.translate(-8,-6)
    g.scale(-1,1)
    g.rotate(lift? .1 : attack ? 1.33 : pose==='follow' ? .87 : .56)
    starter(g,gear,side)
    rect(g,p['#'],-2,-2,5,5)
    rect(g,p.m,-1,-1,3,3)
    g.restore()
  } else if (gear === 'axes') stamp(g, axe, -12, -13, p)
  else if (bow || pole || magic || gun || gear === 'builder' || (starterBlade && !up && gear!=='sword')) {
    rect(g, p['#'], -6, -8, 7, 6)
    rect(g, p.c, -5, -7, 5, 4)
    rect(g, p.l, -5, -7, 4, 1)
    if (gear === 'healer') {
      rect(g, p.w, -4, -7, 2, 5)
      rect(g, p.w, -5, -6, 4, 2)
    }
  } else if(barbarian && !green) {
    rect(g,p['#'],-6,-7,5,5)
    rect(g,p.c,-5,-6,3,3)
  } else stamp(g, shield, up ? (pose === 'bash' ? 7 : 4) : -7, up ? -12 : -9, p)
  if (gear === 'shield' || gear === 'knight')
    stamp(
      g,
      [
        '#########',
        '#hhgghhh#',
        '#hcccscm#',
        '#hcgccsm#',
        '#hcggcsm#',
        '#hcgccsm#',
        '#hcggcsm#',
        '#hcccscm#',
        '#mmggmmm#',
        '#########',
      ],
      -6,
      -10,
      p,
    )
  if (!wild && gear) {
    // A forked Red tabard and a square Blue pennant remain different without hue.
    rect(g,p['#'],-9,-11,6,7)
    rect(g,p.c,-8,-10,4,5)
    rect(g,p.l,-8,-10,4,1)
    if (side) {
      rect(g,p.l,-8,-6,1,2)
      rect(g,p.l,-5,-6,1,2)
      rect(g,p.s,-7,-7,2,2)
    } else rect(g,p.w,-7,-9,2,2)
  }
  g.restore()
}

// The same cell dimensions and body are used for every rank. A single atlas
// keeps moving between walk, swing and hit poses cheap even for both armies.
export function knightAtlas() {
  const w = CELL * POSES.length,
    h = CELL * 12
  const g = canvas(w, h * 2)
  for (let row = 0; row < 12; row++)
    for (const [j, pose] of POSES.entries()) {
      g.save()
      g.translate(j * CELL + 24, row * CELL + 36)
      drawKnight(
        g,
        (row & 1) as Side,
        row < 8 && !!(row & 2),
        pose,
        row >= 8 ? !!(row & 2) : !!(row & 4),
        row >= 8,
      )
      g.restore()
    }
  // Bake a one-pixel rim around the controlled body in the same atlas. It
  // follows every pose and works when the player is controlling infantry.
  const rim = canvas(w, h)
  rim.drawImage(g.canvas, 0, 0)
  rim.globalCompositeOperation = 'source-in'
  rect(rim, '#fff093', 0, 0, w, h)
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
  ])
    g.drawImage(rim.canvas, x, y + h)
  g.drawImage(g.canvas, 0, 0, w, h, 0, h, w, h)
  const base = Texture.from(g.canvas)
  base.source.scaleMode = 'nearest'
  const cells = Array.from(
    { length: 24 },
    (_, row) =>
      Object.fromEntries(
        POSES.map((p, j) => [
          p,
          new Texture({
            source: base.source,
            frame: new Rectangle(j * CELL, row * CELL, CELL, CELL),
          }),
        ]),
      ) as Record<Pose, Texture>,
  )
  return (s: Side, commander: boolean, pose: Pose, flash: boolean, axe = false, local = false) =>
    cells[(local ? 12 : 0) + s + (axe ? 8 + (flash ? 2 : 0) : (commander ? 2 : 0) + (flash ? 4 : 0))][pose]
}
