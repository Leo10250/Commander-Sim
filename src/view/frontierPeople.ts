import { Rectangle, Texture } from 'pixi.js'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { FrontierWagon } from '../game/frontier'

const p = {
  k: '#302338', b: '#7d412c', m: '#bd673a', t: '#edaa53', y: '#ffe289',
  w: '#fff8d8', s: '#73839c', i: '#cbe1ea', r: '#f65b45', l: '#9adb48', f: '#ffc28f',
}
const soil = '#29213355'
const aprons = {
  logger: ['#407c59', '#92da75', '#ed8538', '#ffd297'],
  smith: ['#903844', '#fb7141', '#4c3c4d', '#ebad77'],
  grocer: ['#247880', '#6ae0bb', '#fff6dc', '#ffc28f'],
  baker: ['#85519e', '#ef99db', '#ffcd5e', '#ca7955'],
  farmer: ['#ba522e', '#ffa939', '#ffe278', '#ffd89d'],
  porter: ['#4b6174', '#a6ddda', '#b64e3b', '#d99065'],
  orc: ['#945847', '#f5ad45', '#cf4a36', '#a5d65f'],
}
export type Job = keyof typeof aprons
type Pose = 'walk' | 'loaded' | 'work' | 'flee' | 'greet'
const fruit = [
  '..ll.l...', '.krlryk..', 'kyryryyk.', 'ktttttttk', '.kmbmbmk.', '.kttmttk.', '..kkkkk..',
]

// One-pixel stair steps keep small moving tools and harnesses as crisp as
// the static silhouettes at fractional zoom.
export function shaft(g: Brush, x: number, y: number, dx: number, dy: number, color: string) {
  const n = Math.max(Math.abs(dx), Math.abs(dy))
  for (const d of [1, 0]) for (let i = 0; i <= n; i++)
    rect(g, d ? p.k : color, x + dx * i / n - d, y + dy * i / n - d, 1 + 2 * d, 1 + 2 * d)
}

function person(g: Brush, job: Job, pose: Pose, frame: number) {
  const [coat, trim, cap, skin] = aprons[job]
  const pal = { ...p, c: coat, h: trim, a: cap, f: skin }
  const flight = pose === 'flee', work = pose === 'work'
  const walking = flight || pose === 'walk' || pose === 'loaded'
  const step = walking ? (frame & 1 ? -1 : flight ? 3 : 1) : 0
  oval(g, soil, 0, 0, 7, 2)
  rect(g, p.k, -3 - step, -3, 3, 4)
  rect(g, p.k, 1 + step, -3, 3, 4)
  const lean = flight || work && frame === 2 ? 2 : 0
  const dip = walking ? -(frame & 1) : work ? [0, -1, 1, 1][frame] : 0
  g.translate(lean, dip)
  if (flight) stamp(g, ['h.hhhhhh.', '.hcchcchh', '....ccccc'], -11, -9, pal)
  stamp(g, [
    '..kkkkk..', '.khhhcck.', 'khchhcchk', 'kfccchcfk', 'kkmbymbkk', '.kchhhck.', '.kkkkkkk.',
  ], -4, -9, pal)
  // Work clothes tell the trades apart on the walk back, hands empty.
  stamp(g, [
    '..kkkkkk..', '.kbaaaaak.', 'kbaaaaaaak', 'kbbfffffk.', 'kbfkfkwfk.', '.kbfffffk.', '..kkkkkk..',
  ], -4, -14, pal)
  if (job === 'baker') {
    stamp(g,['..kkk..kkk..','.kwwwkkwwwk.','kwiwwwwwwwwk','kwiiwwwwwiwk','.kiiiiiiik.','.kwwwwwwwk.','..kkkkkkk..'],-5,-19,p)
    rect(g,p.w,-1,-7,4,3)
  } else if (job === 'farmer') {
    stamp(g, ['....kkkkk....', '...kyaaaak...', '..kyaaaaatk..', 'kkkbbbbbbbkkk', 'kyyyyyyyyyyyk', '.kkkkkkkkkkk.'], -6, -17, pal)
  } else if (job === 'smith') {
    stamp(g, ['kmbbbbbbbk', 'kkbbmybbk.', '.kkbbbkk..'], -3, -9, p)
    rect(g, p.i, -3, -12, 7, 1)
    stamp(g,['.kkkkkkkk.','kssiiiiisk','ksskkkkssk','kkgykkgykk'],-4,-15,p)
    if(work && frame===2)for(const x of [8,12,15])rect(g,p.y,x,x===12?-10:-7,1,2)
  } else if (job === 'orc') {
    stamp(g, ['kk..w..w.', '.lfkwwwwk', '..kffffk.'], -4, -10, pal)
    rect(g, p.y, -2, -15, 2, 3)
    stamp(g,['wk...kw','kwkkkwk','.krrrk.'],-4,-16,p)
  } else if (job==='logger') {
    stamp(g,['....kkk....','..kkrrrkk..','.krrrrrrrk.','krtrtrtrtrk','.kkkkkkkkk.'],-5,-17,p)
    stamp(g,['kbbkkbbk','kbbffbbk','.kbbbbk.','..kbbk..'],-3,-9,p)
  } else if (job==='porter') {
    stamp(g,['..kkkk.','.kyyyyk','ktttttk','kbttbtk','kbttbtk','ktttttk','.kkkkk.'],-8,-10,p)
    rect(g,p.i,-4,-13,8,1)
  } else {
    stamp(g, ['..kkkkk..', '.kaaaahkk', 'kahaaaaak', 'kaakkkk..', 'kak......'], -5, -15, pal)
  }
  if (flight) {
    stamp(g, ['..yy...', '.ktkk..', 'kyyttk.', 'kyttmtk', '.kkkkk.'], -6, -8, p)
    rect(g, p.k, 4, -9, 4, 3)
    rect(g, skin, 5, -9, 2, 2)
  } else if (work) {
    // The handle traces an arc. At impact its head lands on the block.
    const dx = [3, -1, 7, 6][frame], dy = [-6, -8, 2, -1][frame]
    shaft(g, 4, -6, dx, dy, p.t)
    const head = job === 'logger' || job === 'orc'
      ? ['...kk.', '.kkwik', 'ksswik', '.kkwik', '...kk.']
      : ['.kkkkk.', 'kiwwwik', 'kissssk', '.kkkkk.']
    stamp(g, head, 1 + dx, -8 + dy, p)
    rect(g, p.k, 2, -8, 4, 4)
    rect(g, skin, 3, -7, 2, 2)
  } else if (pose === 'loaded') {
    if (job === 'logger' || job === 'porter')
      stamp(g, ['.kkkkkkkkkkkkkk.', 'kyttbbttttbbtyyk', 'kmmmbbmmmmbbmymk', 'kbbbkbbbbbkbbbtk', '.kkkkkkkkkkkkkk.'], -5, -7, p)
    else if (job === 'farmer')
      stamp(g, ['.yy....y.', '..tyy.yty', '..yttyty.', '...yttt..', '...kbkk..', '...tym...'], 0, -10, p)
    else stamp(g, fruit, 0, -9, p)
    rect(g, skin, -1, -6, 3, 2)
  } else if (pose === 'greet') {
    const lift = frame & 1
    rect(g, p.k, 3, -8 - lift, 4, 4)
    rect(g, skin, 4, -7 - lift, 2, 2)
  }
}

function workstand(g: Brush, forge: boolean) {
  oval(g, soil, 0, 0, 8, 2)
  stamp(g, forge ? [
    'kkkkkkkkkkkkkk', 'kiiiiiryyiiiik', '.kssssssssssk.', '..kkksssskkk..',
    '....kssssk....', '...kkiiiikk...', '..kkkkkkkkkk..',
  ] : [
    '...kkkkkkk...', '..kyyyyttyk..', '.kyttbbttyyk.', '.kmtyyyttbmk.',
    '.kbmmttmbbmk.', '.kbtmbbmtbmk.', 'kkbmmmbmmbbkk', 'kkkkkkkkkkkkk',
  ], -6, forge ? -6 : -7, p)
}

function hen(g:Brush,i:number) {
  const peck = i===2
  oval(g,soil,0,0,5,2)
  rect(g,p.b,-2-i%2,-2,1,3)
  rect(g,p.b,1+i%2,-2,1,3)
  stamp(g,['.kkkk....','kwwwwkkk.','.kiwwwwwk','..kwwwwik','...kkkkk.'],-6,-6,p)
  stamp(g,['.rrr..','.kwkr.','.kwwyy','..ww..'],1,peck?-5:-9,p)
}

export function horse(g: Brush, frame: number, view: number) {
  oval(g, soil, 0, 0, view ? 8 : 14, 3)
  const bob = frame & 1
  for (const i of [-1, 1]) for (const near of [-1, 1]) {
    const step = near * i * [3, 0, -3, 0][frame]
    const lift = (frame === 1 && near === i) || (frame === 3 && near !== i)
    const x = view ? i * 3 : i * 7 + near
    const toe = x + (view ? 0 : step), y = (lift ? -2 : 0) + (view && near < 0 ? -4 : 0)
    shaft(g, x, -9, toe - x, y + 8, near > 0 ? p.m : p.b)
    rect(g, p.k, toe - 1, y - 1, 4, 2)
  }
  g.translate(0, -bob)
  if (view) {
    stamp(g, [
      '...kkkkkkk...', '..kbmttttmk..', '.kbtttyyttmk.', 'kbmmtmtmmtmmk', 'kbmmmmbbmmmbk',
      'kbmmbbbbmmmbk', 'kbbmmbbbbmbbk', '.kbmbmbbmbbk.', '..kkkkkkkkk..',
    ], -6, -16, p)
    if (view < 0) {
      stamp(g, ['kk....kk', 'ktkkkkmk', 'kbbbbbmk', '.kkkkkk.'], -3, -20, p)
      stamp(g, ['.kkkk.', '.kbbk.', '.kbbk.', '.kbkk.', 'kbbk..', 'kkk...'], -2 + bob, -11, p)
    } else {
      stamp(g, [
        'kk.....kk', 'kmkkkkkmk', 'kbbbtbbbk', '.kmwywmk.', '.kwkykwk.',
        '.kmwywmk.', '..kyyyk..', '.kwiwiwk.', '..kkkkk..',
      ], -4, -20, p)
    }
    return
  }
  stamp(g, ['...kkkkkk.', '..kbbbbbbk', '.kbbkkkbbk', 'kbbk......', 'kbk.......', 'kbk.......', 'kk........'], -16 - bob, -14, p)
  stamp(g, [
    '.................kkkk.', '..kkkkkkkkk....kkbtmk.', '.ktttyttmmmkkkkbbtmk..',
    'kmtmmmmmmmtmmbbbtmmk..', 'kmtmmmmmmmtmmbmttmmk..', 'kmmmmmmmmmtmmmtmwmmk..',
    'kbmmmmmmmmmbmbbmwmbk..', 'kbbmmmmbbbbybbmtmbk...', '.kbmbbbbkbbbkbbmbk....',
    '.kkk.kkkkkkk.kkkk.....',
  ], -10, -16, p)
  stamp(g, [
    '..kk..kk.....', '..kmkkmk.....', '.kbbtttmkk...', 'kbbmtkwytmk..', 'kbbmmkmyyykk.',
    'kbbmbmwwwwwwk', '.kbmyykwkwkwk', '.kmbykk.kkkk.', '.kmtyk.......', 'kmtmk........',
  ], 4, -21 + (frame === 0 ? 1 : 0), p)
  rect(g, p.y, 0, -10, 8, 1)
}

function wheel(g: Brush, x: number, y: number, frame: number) {
  oval(g, p.k, x, y, 6, 6)
  oval(g, p.t, x, y, 5, 5)
  oval(g, p.b, x, y, 4, 4)
  for (let i = 0; i < 4; i++) {
    const a = (i + frame / 4) * Math.PI / 2
    for (let j = 2; j <= 4; j++)
      rect(g, p.y, x + j * Math.cos(a), y + j * Math.sin(a), 1, 1)
  }
  oval(g, p.k, x, y, 2, 2)
  rect(g, p.i, x - 1, y - 1, 2, 2)
}

export function wagon(g: Brush, kind: FrontierWagon['kind'], frame: number, view: number, loaded = true) {
  const trade = kind === 'trade', torn = kind === 'refugees'
  const tarp = torn ? '#c29279' : '#fff1bd'
  const width = view ? 21 : 31, x = -Math.floor(width / 2)
  oval(g, soil, 0, 0, -x + 4, 4)
  g.save()
  g.translate(0, -(frame & 1))
  rect(g, p.k, x, -17, width, 10)
  rect(g, p.b, x + 1, -16, width - 2, 7)
  if (!trade) {
    const cx = view ? 0 : -5
    oval(g, p.k, cx, -18, 11, 10)
    oval(g, tarp, cx, -18, 10, 9)
    oval(g, p.b, cx + (view ? 0 : 4), -18, 6, 8)
    oval(g, p.k, cx + (view ? 0 : 5), -18, 5, 7)
    rect(g, torn ? p.b : p.t, cx - 6, -26, 2, 11)
    if (torn) rect(g, p.b, cx - 4, -23, 3, 3)
    // A passenger peeks through the opening of the tilt.
    stamp(g, ['.kkkkk.', 'kyyyytk', 'kfkfkfk', '.kfffk.', 'kllkllk', 'kfffffk'], cx + (view ? -3 : 1), -22, p)
    if (!view) stamp(g, ['.kkkkk.', 'krrrffk', 'krfkffk', '.kfffk.', '..kffk.'], -12, -19, p)
  } else if (loaded) {
    stamp(g, ['.kkkkkkkk.', 'kytttttttk', 'kmybbbybmk', 'kbmybybmmk', 'kmbbybbtmk', 'kttytyttmk', 'kkkkkkkkkk'], x + 1, -21, p)
    stamp(g, fruit, x + 2, -26, p)
    stamp(g, ['..kk....', '.kyykk..', 'kyyttyk.', 'ktyyyytk', 'ktttttmk', 'kkkkkkkk'], x + 10, -20, p)
  }
  if (view >= 0) {
    const cx = view ? 3 : 8
    stamp(g, [
      '..kkkkkk..', '.kyyyyyyk.', 'kytttttttk', '.kffkfkfk.', '.kbfffffk.', '..kbbbkk..',
      '.kllbbllk.', 'klllklllfk', 'kkkkkkkkkk',
    ], cx - 3, -24, p)
  }
  rect(g, p.k, x - 1, -13, width + 2, 8)
  rect(g, p.t, x, -12, width, 2)
  rect(g, p.m, x, -10, width, 2)
  rect(g, p.b, x, -8, width, 2)
  for (let j = x + 2; j < -x; j += 7) rect(g, p.y, j, -12, 1, 4)
  g.restore()
  if (view) {
    for (const i of [-1, 1]) {
      rect(g, p.k, i * 11 - 2, -13, 5, 14)
      for (let j = 0; j < 3; j++) rect(g, p.t, i * 11 - 1, -12 + (j * 4 + frame) % 12, 3, 1)
    }
  } else for (const i of [-9, 9]) wheel(g, i, -5, frame)
}

function wheelRuts(g: Brush, v: number) {
  for (let j = 0; j < 48; j += 3) {
    const r = Math.round(Math.sin(j * 1.2 + v) + Math.sin(j * .36 + v * 3))
    rect(g, '#72543383', j - 24, -12 + r, 3, 24 - r)
    rect(g, '#bc9056', j - 24, -10 + r, 3, 20 - r)
    rect(g, '#dbb975', j - 24, -9 + r, 3, 17 - r * 2)
    for (const k of [-6, 5]) {
      rect(g, '#a97b49', j - 24, k, 3, 2)
      rect(g, '#e9ca84', j - 24, k + 2, 3, 1)
    }
    if (j % 4 === 0) rect(g, '#b78e57', j - 24, r, 3, 1)
    else rect(g, '#ebce8a', j - 24, 2 - r, 2, 1)
  }
}

// One shared nearest-neighbour sheet, with (24,36) at each actor's feet.
// Use a second anchor at the cell centre for roads and harness beams.
export function peopleAtlas() {
  const size = 48, cols = 16
  const sheet = canvas(size * cols, size * cols)
  const source = Texture.from(sheet.canvas).source
  source.scaleMode = 'nearest'
  let n = 0
  function cell(paint: (g: Brush) => void, pivot = 36) {
    const x = n % cols * size, y = Math.floor(n++ / cols) * size
    sheet.save()
    sheet.translate(x + size / 2, y + pivot)
    paint(sheet)
    sheet.restore()
    return new Texture({ source, frame: new Rectangle(x, y, size, size) })
  }
  const frames = (draw: (g: Brush, i: number) => void) =>
    [0, 1, 2, 3].map(i => cell(g => draw(g, i)))
  const poses = new Map<Job, Record<Pose, Texture[]>>()
  for (const job of Object.keys(aprons) as Job[]) {
    poses.set(job, {
      walk: frames((g, i) => person(g, job, 'walk', i)),
      loaded: frames((g, i) => person(g, job, 'loaded', i)),
      work: frames((g, i) => person(g, job, 'work', i)),
      flee: frames((g, i) => person(g, job, 'flee', i)),
      greet: frames((g, i) => person(g, job, 'greet', i)),
    })
  }
  const teams = [-1, 0, 1].map(view => ({
    horse: frames((g, i) => horse(g, i, view)),
    trade: frames((g, i) => wagon(g, 'trade', i, view)),
    empty: frames((g, i) => wagon(g, 'trade', i, view, false)),
    settlers: frames((g, i) => wagon(g, 'settlers', i, view)),
    refugees: frames((g, i) => wagon(g, 'refugees', i, view)),
  }))
  const table = {
    actor: (job: Job, pose: Pose, i: number) => poses.get(job)![pose][i],
    stump: cell(g => workstand(g, false)),
    forge: cell(g => workstand(g, true)),
    teams,
    roads: [0, 1, 2].map(v => cell(g => wheelRuts(g, v), 24)),
    shaft: cell(g => {
      rect(g, p.k, -24, -2, 48, 4)
      rect(g, p.t, -24, -1, 48, 1)
      rect(g, p.b, -24, 0, 48, 1)
    }, 24),
    dust: cell(g => {
      oval(g, '#d89955', 1, -2, 5, 2)
      oval(g, '#ffe4a7', -1, -4, 3, 2)
    }),
    chip: cell(g => rect(g, p.t, -2, -2, 4, 2)),
    spark: cell(g => stamp(g, ['..y..', '.ywy.', 'ywwwy', '.ywy.', '..y..'], -2, -4, p)),
    coin: cell(g => stamp(g, ['.kkk.', 'kyyyk', 'kywtk', 'kyttk', '.kkk.'], -2, -5, p)),
    fruit: cell(g => stamp(g, fruit, -4, -7, p)),
    hen: frames(hen),
  }
  source.update()
  return table
}
