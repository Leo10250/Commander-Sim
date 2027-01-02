import { canvas, rect, stamp, type Brush } from './art'

export type StreetRole = 'king' | 'guard' | 'mage' | 'worker' | 'farmer' | 'archer' | 'raider'
type Facing = 'left' | 'right' | 'up' | 'down'
type Action = 'walk' | 'idle' | 'strike' | 'hammer' | 'shoot'
const { abs, round, floor, sin, cos, PI } = Math

// Each row is one native pixel. Highlights stay bright enough to read in tree shade.
const ink = '#201b37', gold = '#ffbf32', sun = '#fff6b1', sky = '#65cfff'
const cloth = {
  '#': ink, w: '#fffef3', v: '#cdeaff', i: '#99adce', d: '#575482',
  y: sun, g: gold, o: '#c36a24', h: sky, b: '#2875f5', m: '#2044be', n: '#172a77',
  k: '#4d2933', r: '#904638', t: '#db8351', f: '#ffd391', p: '#ed9264',
  a: '#30f6ed', l: '#8d57cd', u: '#503591', e: '#d9b3ff', s: '#d13844',
  j: '#17705f', x: '#95d55e', z: '#6b354a',
}

// The coronation party still wears leather, russet copper and violet wool.
// The returning artisans can work blue steel. Crystal inlay comes last.
const coronation = {
  [sky]: '#cc92f1', [cloth.b]: '#8b4abb', [cloth.m]: '#5e328e', [cloth.n]: '#452364',
  [cloth.v]: '#f4b573', [cloth.i]: '#c47044', [cloth.d]: '#834348', [cloth.a]: '#ff96aa',
}
const moonwell = {
  [sky]: '#68f3f7', [cloth.b]: '#0f91dd', [cloth.m]: '#2159c9', [cloth.n]: '#153986',
  [cloth.d]: '#4b6797', [cloth.i]: '#91c9ea', [cloth.v]: '#dcffff', [cloth.a]: '#35ffea',
}

const noviceHats = {
  guard: ['...#####...', '.##ygtro##.', '#yggttorrk#', '#ttrrrkkzk#',
    '#relullluk#', '###########', '.#vi##h#d#.', '..#id##d#..', '...#####...'],
  mage: ['....###....', '..##ell##..', '.#eellllu#.', '.#llygguu#.',
    '#elukkkklu#', '#ulkwkwkll#', '.#llkpkll#.', '..#ulllu#..', '...#####...'],
  worker: ['...#####...', '..#ttrrr#..', '.#trrrrkk#.', '#ogyggogok#',
    '#krktfffrk#', '.#rp#ff#k#.', '.#kt#ff#k#.', '..#tfffp#..', '..######...'],
}
const guildHats = {
  worker: ['....###....', '..##wvg##..', '.#wwivgii#.', '.#wvivgid#.', '#ygggggggo#',
    '#rhha#hhak#', '.#########.', '.#rp#ff#k#.', '.#kt#ff#k#.', '..#tfffp#..', '..######...'],
  farmer: ['...#######....', '..#vwwwvvi#...', '.#wwvbbmmmi#..', '.#hbmgogomb#..',
    '.#byygggggbm#.', '.#vrrkkrrri#..', '.#vrf#ff#ki#..', '.#vrp#ff#ki#..', '.#virpffpii#..', '.#iirrrrkdi#..', '..#########...'],
}
const templeHood = ['.......#.......', '......#y#......', '....##ygg##....', '...#wyyggog#...',
  '..#yygyyggoo#..', '..#ygggagggo#..', '.#ggg#aah#goo#.', '.#go#kwwkk#go#.',
  '.#go#kakak#go#.', '.#go#kkkkk#go#.', '#ygg#kivi#oggo#', '.###wvivvvi###.']
const celestialCrown = [
  '........#........', '.......#w#.......', '..#...#waa#...#..', '.#w#..#ahh#..#y#.',
  '#yg##.#hhb#.##gg#', '#yggg#yyggg#gggo#', '.#yyygwvvvygygo#.', '..#wggaahagggo#..',
  '..#goygggggogo#..', '...###########...',
]
const hideBuckler = [
  '..#######..', '.#gytttgo#.', '#gttrtrtro#', '#ottgogtrk#', '#rrgwyorrk#', '#rtoggotrk#',
  '#orttrttrk#', '.#grrrrok#.', '..#orrrk#..', '...#####...',
]
const prismShield = [
  '.....###.....', '.####wyv####.', '#wvvvgygviid#', '#ghbbgwgbbmg#', '#ghbgwaagbmg#',
  '#gbgwahhhgmg#', '#gmbgahbgmmg#', '#igmbghgmmgi#', '.#igmbgmmgi#.',
  '..#wgbbbgv#..', '...#wgggi#...', '....#wgi#....', '.....#i#.....', '......#......',
]
const robes = {
  mage: ['..#wwvii#..', '.#vggaagv#.', '.#ggwbhgo#.', '.#ygwvogo#.', '.#ygwvgoo#.',
    '#yygwvgggo#', '#ygowvgggo#', '#ygowvgggo#', '#goyyygggo#', '.#########.'],
  worker: ['..#wviid#..', '.#wgwwggv#.', '#vhobbhgbi#', '.#vgbgbgd#.', '.#wwygggi#.',
    '#hwbmnmbmi#', '#vwgggggvi#', '.#iwwvvid#.', '..#######..'],
  farmer: ['..#wvvii#..', '.#wwgagvv#.', '.#bhgwghb#.', '.#bbgwgmm#.', '.#wvgwgvi#.',
    '#vwbgwgbbi#', '#vwbgwgbmi#', '#vwyggggvi#', '#vwvvvvvid#', '.#########.'],
}

const crown = [
  '.......#.......',
  '..#...#y#...#..',
  '.#y#..#g#..#g#.',
  '.#wg##ygg##go#.',
  '..#yyyyayggg#..',
  '..#wgghahggo#..',
  '..#gooogooo#...',
]

const faces = {
  king: [
    '...#########...',
    '..#rttrrkkkr#..',
    '.#rrrppppprkk#.',
    '.#rkfffffffkk#.',
    '.#pkf##ff##kp#.',
    '..#tf#fff#ft#..',
    '..#kppffffpk#..',
    '...#kpprppk#...',
    '....#######....',
  ],
  profile: [
    '...#########...',
    '..#rttrrrrkk#..',
    '.#rrrkkkpppf#..',
    '.#rkkttkffft#..',
    '.#kkpppkff##f#.',
    '.#rktpkfff#ff#.',
    '..#kkkppffff#..',
    '...#kkppprff#..',
    '....########...',
  ],
  hair: [
    '...#########...',
    '..#rrttrrrrr#..',
    '.#rrttrrrrkrk#.',
    '.#rtrrrkrrkrk#.',
    '.#prrrrkkrrkp#.',
    '..#rrkrkkrkk#..',
    '..#kkkrrkkkk#..',
    '...##kk#kk##...',
    '.....##.##.....',
  ],
}

const helmets = {
  guard: [
    '.....#.....',
    '....#w#....',
    '..##ygg##..',
    '.#wwwviii#.',
    '#wwvviiidd#',
    '#wvviiiddd#',
    '#hhbbmmmnn#',
    '###########',
    '.#vi##h#d#.',
    '..#id##d#..',
    '...#####...',
  ],
  raider: [
    '...#.....#...',
    '..#y#####g#..',
    '.#yg#dzz#og#.',
    '#yg##szzz##g#',
    '#gg#sspzz##o#',
    '.##pssssszz#.',
    '..#szzzzzkk#.',
    '..#########..',
    '..#kgy#ygk#..',
    '...#kzzzkk#..',
    '....######...',
  ],
  mage: [
    '...######......',
    '....#eeluk.....',
    '.....#elluk....',
    '.....#elluu#...',
    '....#elllluu#..',
    '...#yyggaago#..',
    '.##eellllluu##.',
    '#ellllluuuuuuu#',
    '.#############.',
    '...#wkakakv#...',
    '...#vikkkiv#...',
    '....#viii##....',
  ],
  archer: [
    '....####....',
    '...#hhbb#...',
    '..#hbbmmm#..',
    '.#hbbhnnnn#.',
    '.#bbnkpppn#.',
    '.#bnkf#f#f#.',
    '.#mnpf#f#p#.',
    '.#mntffffn#.',
    '..#mmgnnn#..',
    '...######...',
  ],
  farmer: [
    '....######....',
    '...#yygggo#...',
    '...#ygggoo#...',
    '..#rrsssszr#..',
    '.#yyygggggoo#.',
    '#ygggoooooooo#',
    '.############.',
    '...#rf#f#k#...',
    '...#rp#f#k#...',
    '...#rpffpk#...',
    '....#rrrk#....',
  ],
  worker: [
    '...#####...',
    '..#wyygg#..',
    '.#yygggoo#.',
    '.#yggoooo#.',
    '##gyyyggg##',
    '#yygggoooo#',
    '.#########.',
    '.#rp#ff#k#.',
    '.#kt#ff#k#.',
    '..#tfffp#..',
    '..######...',
  ],
}
const armor = {
  king: [
    '..###########..',
    '.#wygggyggggg#.',
    '#yghhbgaghbmoo#',
    '#goibbogoombdg#',
    '.#vmhbbgbmmdv#.',
    '..#mhbgygbmn#..',
    '..#kkkygokkk#..',
    '..#rrrgymrrk#..',
    '.#bnbbmgmmnnn#.',
    '.#ygggo#gggoo#.',
    '..#####.#####..',
  ],
  guard: ['..#######..', '.#wvgmgii#.', '#vibhghbid#', '.#mbbgmmn#.', '..#kggkk#..', '.#bmmbmmn#.', '.#oggoogo#.', '..###.###..'],
  raider: ['..#######..', '.#iisssdd#.', '#dddsgszdd#', '.#zzpsszk#.', '..#kgokk#..', '.#szsszzk#.', '.#zzszzkk#.', '..###.###..'],
  mage: ['..#######..', '.#eevavlu#.', '.#levgvlu#.', '.#ulgvglu#.', '.#ulgvlul#.', '#uellgvllu#', '#yggggggoo#', '.#########.'],
  worker: ['..#######..', '.#vowwgoi#.', '.#vrrrrri#.', '.#irgggrd#.', '.#irrorrd#.', '..#kkggk#..', '..#bnbnm#..', '..#######..'],
  farmer: ['..#######..', '.#yygggoi#.', '.#jvwwwix#.', '.#xvwwwij#.', '.#jviiiij#.', '#jxvwwwwij#', '#jjvvvvijj#', '.#########.'],
  archer: ['..#######..', '.#bhbbbon#.', '.#mmmbomn#.', '.#mbboro#..', '..#kgokk#..', '..#bmbmn#..', '.#mmmbbmn#.', '..#######..'],
}
const shield = [
  '#############',
  '#yyyyggggggg#',
  '#ghbbbbbbbmg#',
  '#ghbbbybbmmg#',
  '#ghbybybybmg#',
  '#gbbbygybbmg#',
  '#gbbyggggmng#',
  '.#gbbbgmmng#.',
  '.#gmbbgmmng#.',
  '..#gmmnnng#..',
  '...#ggggo#...',
  '....#ggo#....',
  '.....###.....',
]

function segment(g: Brush, c: string, x: number, y: number, dx: number, dy: number, size = 1) {
  const steps = Math.max(1, abs(dx), abs(dy))
  for (let i = 0; i <= steps; i++) rect(g, c, x + dx * i / steps, y + dy * i / steps, size, size)
}

function cloak(g: Brush, x: number, y: number, phase: number, side: boolean, marching: boolean, tier: number) {
  // Three cloth folds follow the shoulder. The gold border lags the free end.
  const drop = tier === 1 ? 10 : side && marching ? 12 : 15
  const flare = tier === 1 ? 4 : side ? 8 : 9
  const trail = tier === 1 ? 4 : side ? marching ? 12 : 8 : 6
  // Draw one row across the folds, cropping each column at the rippling hem.
  for (let row = drop + 2; row >= 0; row--) {
    const t = row / drop
    const width = round(9 + t * flare)
    const offset = t * sin(phase - t * 3)
    const left = x - round(width / 2 + t * trail + 1.5 * offset)
    for (let i = 0; i <= width; i++) {
      const f = i / width
      const hem = drop + round(1.25 * sin(phase + f * 5))
      if (row > hem) continue
      const edge = !i || i === width || !row || row === hem
      const trim = row === hem - 1 || i === width - 1 || i === 1
      const color = edge ? ink : tier === 1 && trim ? cloth.u : tier === 3 && trim ? cloth.w
        : trim || (tier >= 2 && row === hem - 3 && i % 3 === 1) ? gold
        : tier === 3 && (i === 2 || i === width - 2 || row === hem - 2) ? cloth.a
        : f < .22 ? cloth.m : f < .31 ? cloth.h : f < .6 ? cloth.b : f < .71 ? cloth.m : f < .85 ? cloth.b : cloth.n
      rect(g, color, left + i, y + row, 1, 1)
    }
  }
}

function weapon(g: Brush, role: StreetRole, action: Action, x: number, y: number, n: number, face: Facing, tier: number) {
  const chop = action === 'hammer' || action === 'strike'
  const angle = PI * (chop ? [.08, -.05, -.08, .22, .48, .54, .46, .16][n]
    + (face === 'down' ? .24 : face === 'up' ? -.18 : 0) : face === 'up' ? .14 : .105)
  const dx = sin(angle), dy = -cos(angle)
  const pole = (length: number, base: number, color: string) => {
    const u = x - round(base * dx), v = y - round(base * dy)
    const h = round((length + base) * dx), k = round((length + base) * dy)
    segment(g, ink, u - 1, v - 1, h, k, 3)
    segment(g, color, u, v, h, k)
  }
  if (role === 'king' || role === 'raider') {
    const reach = role === 'king' ? tier === 1 ? 11 : 15 : 9
    const h = round(dx * reach), k = round(dy * reach)
    segment(g, ink, x - 2, y - 2, h, k, 4)
    segment(g, ink, x - 1, y - 1, h + round(dx), k + round(dy), 3)
    segment(g, tier === 3 ? cloth.h : role === 'king' ? gold : cloth.i, x - 1, y - 1, h, k, 2)
    segment(g, cloth.w, x - 1, y - 1, h, k)
    if (role === 'king') segment(g, tier === 3 ? cloth.a : sun, x, y - 1, h - 1, k)
    const sx = x + round(dx * 3), sy = y + round(dy * 3)
    const a = round(dy * 3), b = round(-dx * 3)
    segment(g, ink, sx - a - 1, sy - b - 1, a * 2, b * 2, 3)
    segment(g, gold, sx - a, sy - b, a * 2, b * 2)
    rect(g, sun, sx - 1, sy - 1, 2, 2)
    if (tier === 3) stamp(g, ['..g..', '.gwg.', 'gwaag', '.gbg.', '..g..'], sx - 2, sy - 2, cloth)
    if (role === 'king' && !chop && n === 2) {
      rect(g, sun, x + h - 3, y + k + 1, 5, 1)
      rect(g, cloth.w, x + h - 1, y + k - 1, 1, 5)
    }
  } else if (role === 'worker') {
    pole(7, 2, cloth.t)
    const sx = x + round(dx * 7), sy = y + round(dy * 7)
    const a = round(dy * 2), b = round(-dx * 2)
    segment(g, ink, sx - a - 2, sy - b - 2, a * 2, b * 2, 5)
    segment(g, tier === 3 ? cloth.m : cloth.d, sx - a - 1, sy - b - 1, a * 2, b * 2, 3)
    segment(g, cloth.v, sx - a - 1, sy - b - 1, a * 2, b * 2)
    if (tier >= 2) rect(g, tier === 3 ? cloth.a : gold, sx - 1, sy - 1, 2, 2)
    if (action === 'hammer' && n === 5) {
      rect(g, sun, sx + 3, sy - 4, 1, 2)
      rect(g, gold, sx + 5, sy - 1, 2, 1)
    }
  } else if (role === 'guard') {
    const length = tier === 1 ? 11 : 14
    pole(length, 6, tier === 3 ? cloth.h : cloth.t)
    const sx = x + round(dx * length), sy = y + round(dy * length)
    segment(g, ink, sx - 1, sy - 1, round(-dx * 4), round(-dy * 4), 4)
    segment(g, cloth.v, sx, sy, round(-dx * 4), round(-dy * 4), 2)
    segment(g, cloth.w, sx, sy, round(-dx * 3), round(-dy * 3))
    rect(g, ink, sx + round(dx * 2), sy + round(dy * 2), 1, 2)
    rect(g, gold, sx - round(dx * 5), sy - round(dy * 5), 2, 2)
    if (tier === 3) stamp(g, ['..#..', '.#w#.', '#waa#', '.#h#.', '..#..'], sx - 2, sy - 2, cloth)
  } else if (role === 'mage') {
    const height = tier === 1 ? 7 : 11
    rect(g, ink, x - 1, y - height, 3, height + 7)
    rect(g, tier === 3 ? gold : cloth.t, x, y - height, 1, height + 6)
    if (tier === 1) stamp(g, ['.###.', '#ygo#', '#ggo#', '.#o#.'], x - 2, y - 9, cloth)
    else if (tier === 3) stamp(g, ['..#...#..', '.#y#.#g#.', '#yg.a.og#', '#ygwaaog#', '#yghhhgo#',
      '.#ygggo#.', '..##g##..', '...#g#...'], x - 4, y - 18, cloth)
    else stamp(g, ['..#..', '.#a#.', '#waa#', '#aah#', '.#h#.', '#gyg#', '.#g#.'], x - 2, y - 15, cloth)
    if (tier !== 1 && n < 4) rect(g, cloth.a, x + 3, y - 15 + n, 1, 1)
  } else if (role === 'archer') {
    const draw = action === 'shoot' ? [1, 3, 5, 7, 8, 9, 0, 0][n] : 0
    for (const dir of [-1, 1]) {
      segment(g, ink, x, y - 1, -1, 4 * dir, 3)
      segment(g, ink, x - 1, y - 1 + 4 * dir, -3, 3 * dir, 3)
      segment(g, tier === 3 ? cloth.a : gold, x + 1, y, -1, 4 * dir)
      segment(g, gold, x, y + 4 * dir, -3, 3 * dir)
      segment(g, cloth.v, x - 3, y + dir * 7, -draw, -7 * dir)
      if (tier === 3) rect(g, cloth.a, x - 4, y + dir * 7, 2, 2)
    }
    if (draw) {
      rect(g, ink, x - draw - 4, y, 16, 2)
      rect(g, sun, x - draw - 3, y, 14, 1)
      rect(g, cloth.w, x - draw + 10, y - 1, 2, 3)
    }
  }
}

function helmet(g: Brush, role: StreetRole, side: boolean, back: boolean, tier: number) {
  if (role === 'king') {
    stamp(g, back ? faces.hair : side ? faces.profile : faces.king, -7, -25, cloth)
    if (tier === 3) stamp(g, celestialCrown, side ? -7 : -8, -34, cloth)
    else stamp(g, crown, side ? -6 : -7, -31, cloth)
    return
  }
  const helm = tier === 1 && (role === 'guard' || role === 'mage' || role === 'worker') ? noviceHats[role]
    : tier >= 2 && (role === 'worker' || (role === 'farmer' && tier === 3)) ? guildHats[role]
    : tier === 3 && role === 'mage' ? templeHood : helmets[role]
  const x = -floor(helm[0].length / 2)
  const y = -13 - helm.length
  stamp(g, helm, x, y, cloth)
  if (tier >= 2 && (role === 'guard' || role === 'archer')) {
    const plume = tier === 2 ? ['.#####..', '#whhbb#.', '.##bmmb#', '...###g#']
      : ['..#.....#', '..#w#..#a', '.#wa#.#ah', '..#whhah#', '...#vag#.', '....#gg#.']
    stamp(g, plume, -6, y - plume.length + 2, cloth)
    if (tier === 3) stamp(g, ['..#..', '.#g#.', '#wah#', '.#g#.'], side ? -1 : -2, -22, cloth)
  }
  if (tier === 2 && role === 'farmer') stamp(g, ['.w.', 'wyw', '.w.'], -4, -22, cloth)
  if (tier === 3 && role === 'worker') stamp(g, ['.#w#.', '#waa#', '.#h#.'], -2, y - 1, cloth)
  if (role === 'guard') {
    if (back) stamp(g, ['#viiddd#', '.#iidd#.'], -4, -16, cloth)
    else if (side) stamp(g, ['#vi###h##', '.#id##.#.'], -3, -16, cloth)
    else stamp(g, ['#ih#h#hi#', '.#ddidd#.'], -4, -16, cloth)
  } else if (back) {
    if (role === 'archer') stamp(g, ['#hbbmn#', '#bbmmn#', '#bmmmn#', '#mmnnn#'], -3, -19, cloth)
    const c = role === 'archer' ? cloth.m : role === 'mage' ? tier === 3 ? gold : cloth.u : role === 'raider' ? cloth.z : cloth.r
    rect(g, c, -3, -16, 7, 2)
    rect(g, ink, -2, -14, 5, 1)
  } else if (side && (role === 'worker' || role === 'farmer')) {
    stamp(g, ['#rktpf#f#', '#rktff#f#', '.#ktfff#.'], -4, -17, cloth)
  } else if (side) {
    const c = role === 'archer' ? cloth.n : role === 'mage' ? cloth.v : role === 'raider' ? cloth.z : cloth.r
    rect(g, c, -3, -16, 3, 2)
    rect(g, role === 'mage' ? cloth.a : role === 'raider' ? gold : ink, 2, -16, 1, 2)
  }
}

function pose(g: Brush, role: StreetRole, facing: Facing, n: number, action: Action, tier: number) {
  const hero = role === 'king', side = facing === 'left' || facing === 'right', back = facing === 'up'
  const walking = action === 'walk', working = action === 'hammer' || action === 'strike'
  const phase = n * PI / 4
  const swing = walking ? sin(phase) : 0
  const forward = working && n >= 4 && n <= 6
  const dip = forward ? 1 : walking ? n % 4 === 0 ? -1 : 0 : n < 2 ? 1 : 0
  const lean = side ? forward ? 2 : walking ? 1 : 0 : 0
  if (facing === 'left') g.scale(-1, 1)
  if (hero && !back) cloak(g, lean - (side ? 3 : 1), -18 + dip, phase, side, walking, tier)

  // Lift one foot while the other remains planted. Offset the near arm in counterphase.
  for (const q of [-1, 1]) {
    const stride = side ? round(swing * q * (hero ? 5 : 4)) : 0
    const foot = side ? stride + q : (hero ? 3 : 2) * q
    const lift = walking ? round(Math.max(0, cos(phase) * q) * 2) : 0
    const hip = hero ? -8 : -6
    segment(g, ink, 2 * q - 2, hip, foot - 2 * q, -hip - 5 - lift, 4)
    segment(g, q > 0 ? cloth.d : cloth.k, 2 * q - 1, hip, foot - 2 * q, -hip - 4 - lift, 2)
    rect(g, ink, foot - 2, -4 - lift, 4, 4)
    rect(g, ink, foot - 2, -2 - lift, 5, 2)
    rect(g, hero ? gold : cloth.t, foot - 1, -3 - lift, 2, 1)
    rect(g, cloth.r, foot - 1, -2 - lift, 3, 1)
  }
  g.translate(lean, dip)
  for (const q of [-1, 1]) {
    const armed = q === 1 && role !== 'farmer'
    const reach = armed && (forward || action === 'shoot' || role === 'archer') ? 2 : 0
    const x = q * ((hero ? 9 : 7) + (side ? round(-swing) : 0) + reach)
    const y = (hero ? -12 : -9) + (side ? 0 : round(swing * q)) - (working && n < 4 ? 3 : 0)
    const shoulder = (hero ? 5 : 4) * q
    const h = hero ? -15 : -12
    segment(g, ink, shoulder - 2, h - 1, x - shoulder, y - h, 5)
    const sleeve = role === 'raider' ? cloth.s : role === 'mage' ? tier === 3 ? gold : cloth.l : cloth.i
    segment(g, sleeve,
      shoulder - 1, h, x - shoulder, y - h, 3)
    if (armed) weapon(g, role, action, x, y, n, facing, tier)
    rect(g, ink, x - 2, y - 1, 4, 4)
    rect(g, hero ? gold : cloth.f, x - 1, y, 2, 2)
  }
  const robed = tier === 3 && (role === 'worker' || role === 'farmer' || role === 'mage')
  stamp(g, robed ? robes[role] : armor[role], hero ? -7 : -5, hero ? -17 : -13, cloth)
  if (hero && tier >= 2) {
    for (const dx of [-8, 4]) stamp(g, tier === 3 ? ['..w..', '.way.', 'wvvig', 'ghbyg', '.ggg.']
      : ['.yyg.', 'ygigo', '#mbo#'], dx, -17, cloth)
  }
  if (tier === 2 && (role === 'mage' || role === 'farmer' || role === 'worker'))
    stamp(g, ['ghbbbg', '.mggm.', '..gm..'], -3, -13, cloth)
  helmet(g, role, side, back, tier)
  if (role === 'guard') {
    const crest = tier === 1 ? hideBuckler : tier === 3 ? prismShield : shield
    stamp(g, crest, back ? -7 : side ? -9 : -11, tier === 1 ? -12 : -14, cloth)
  }
  if (role === 'farmer') stamp(g, [
    '..#..#..#..', tier === 3 ? '.#a##a##a#.' : '.#x##x##x#.', '..jxjxjxj..', '.#########.', '#gygygygyg#',
    '#rttttooor#', '.#rttttor#.', '.#goooggg#.', '..#######..',
  ], back ? -5 : side ? -11 : -6, -13, cloth)
  if (hero && back) {
    cloak(g, 0, -18, phase, false, walking, tier)
    if (tier === 3) stamp(g, ['.g..y..g.', 'gy.gwg.yg', '.y.waagw.', '..yghgy..', '...gyg...', '....g....'], -6, -15, cloth)
    else if (tier !== 1) stamp(g, ['...y...', '.y.g.y.', '..ygg..', '.ggyg..', '...g...', '..g.g..'], -4, -15, cloth)
  }
}

// Quantise only the animation pose. Foot travel follows the caller’s distance clock.
const frames = new Map<string, HTMLCanvasElement>()
export function streetPerson(g: CanvasRenderingContext2D, role: StreetRole, x: number, y: number,
  face: Facing, step: number, time: number, action: Action = 'idle', tier = 0): void {
  // Raiders do not inherit the settlement's upgrades. Tier 0 is the original street.
  if (role === 'raider' || (tier !== 1 && tier !== 2 && tier !== 3)) tier = 0
  const n = floor(action === 'walk' ? step * 4 / PI : time * (action === 'idle' ? 4 : 11)) & 7
  const key = role + face + action + n + tier
  let sheet = frames.get(key)
  if (!sheet) {
    const brush = canvas(64, 48)
    brush.translate(32, 40)
    if (tier === 1) brush.palette = coronation
    if (tier === 3) brush.palette = moonwell
    pose(brush, role, face, n, action, tier)
    sheet = brush.canvas
    frames.set(key, sheet)
  }
  const smooth = g.imageSmoothingEnabled
  g.imageSmoothingEnabled = false
  g.drawImage(sheet, round(x) - 32, round(y) - 40)
  g.imageSmoothingEnabled = smooth
}
