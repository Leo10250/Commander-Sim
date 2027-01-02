import { Rectangle, Texture } from 'pixi.js'
import { canvas, oval, rect, stamp, type Brush } from './art'
import type { FrontierWagon } from '../game/frontier'
import { TILT } from '../game/model'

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
type Pose = 'walk' | 'loaded' | 'work' | 'flee' | 'greet' | 'idle'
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

const rhythm = [0, 1, 2, 1, 0, -1, -2, -1]

// Trade clothes leave the face and tools visible. Boots, shoulders and hands
// use the same grid and eight-step gait as a soldier on the road.
export function person(g: Brush, job: Job, pose: Pose|'fly', frame: number, tool?: 'pick'|'push') {
  const [coat, trim, cap, skin] = aprons[job]
  const ink = '#191630', i = frame & 7
  const pal = { ...p, k: ink, c: coat, h: trim, a: cap, f: skin, d: '#462939', e: '#cc6a43', g: '#f7a536' }
  const draw = (rows: string[], x: number, y: number) => stamp(g, rows, x, y, pal)
  const fleeing = pose === 'flee', working = pose === 'work'
  const walking = fleeing || pose === 'walk' || pose === 'loaded'
  const stride = walking ? rhythm[i] * (fleeing ? 2 : 1) : 0
  const lean = fleeing ? 2 : working ? [0,-1,-1,0,2,2,1,0][i] : 0
  const lift = working ? [0,-1,-2,-1,1,1,0,0][i] :
    walking ? (i % 4 === 2 ? -1 : 0) : i === 5 || i === 6 ? 1 : 0
  g.save()
  if (pose !== 'fly') oval(g, '#14223557', 0, 0, 9, 3)
  for (const side of [-1, 1]) {
    const x = side * (3+stride)
    const step = walking && i!==0 && Math.sign(rhythm[(i+2)%8])===side ? (fleeing ? 3 : 2) : 0
    shaft(g, side*2, -5, x-side*2, 4-step, coat)
    rect(g, ink, x-2, -2-step, 6, 3)
    rect(g, pal.b, x-1, -2-step, 4, 2)
    rect(g, pal.t, x+1, -2-step, 2, 1)
  }
  g.translate(lean, lift)
  if (fleeing) draw(['k...kkkkkkkkk','kkkhhhhccccck','..kcccccchhhk','...kkkkkkkkkk'], -16, -12+rhythm[i])
  if (job === 'porter') draw([
    '..kkkkkk.', '.kyyyytkk', 'ktttttmtk', 'kmmbbmbbk', 'kmtmtmtbk',
    'kmtmtmtbk', 'kbbbybbbk', 'kmttmtmbk', 'kbmmmmbbk', '.kkkkkkk.',
  ], -12, -13)
  draw([
    '..kkkkkkkkkk.', '.khhhhcchhhck', 'khhhccwcccbbk', 'khcccyyccbbck', 'kcccbhhccbbck',
    '.kbbbyybbbck.', '.kcccyycccbdk', 'kchhccccccbbk', '.kkkkkkkkkkk.',
  ], -6, -12)
  if (job === 'smith' || job === 'baker') draw([
    'kk...kk.', 'kakkkaak', 'kaaaaadk', 'kaaaaddk', 'kaaaaddk', 'kdaaaadk', '.kkkkkk.',
  ], -3,-11)
  draw([
    '...kkkkkkkk..','..kbbmmmmmbk.','.kbbmmmmmmmbk','kdbbbbbbfffbk',
    'kdbbbfffffffk','kdbffefffffek','kdeffkkffkkfk','kffefwkffwkfk',
    '.kbeffffffefk','..kbefffffek.','...kkkkkkkk..',
  ], -6,-21)
  // Match the field sprites' eye line and highlights. Keep each trade's
  // hat and tool readable above the shared shoulder and boot grid.
  if (job === 'baker') {
    draw(['..kkk.kkkk.kkk..','.kwwwkwwwwkwwwk.','kwwwwwwwwwwwwwik','kiwwwwwwwwwwwiik',
      '.kiwwiwwwwiwiik.','..kiiiiiiiiiik..','..kwwwwwwwwwik..','...kkkkkkkkkk...'], -8,-25)
  } else if (job === 'farmer') {
    draw(['......kkkkkk.....','....kkyyyyytk....','...kyyyyyyyttk...','...kbbbbbbbbbkk..',
      '.kkttttttttttttk.','kyyyyyyyyyyyytttk','.kkkkkkkkkkkkkkk.'], -8,-23)
  } else if (job === 'smith') {
    draw(['.kkkkkkkkkkk.', 'kssiiiiiiiisk', 'kskkkkkkkkksk','kkgwykikgywkk','..kkk...kkk..'], -6,-21)
    if (tool) draw(['....kkkkkkk...', '..kkyywytttk..', '.kyyyywyttttk.', 'kyyyyywytttttk',
      'kyyyyyyyyyyyykk','kkkkkkkkkkkkkkk'], -7,-23)
    draw(['kmbb....bbk','kbmmmbbmmbk','.kbmmmmmbk.','..kkbbbkk..','....kkk....'], -5,-13)
  } else if (job === 'orc') {
    draw(['kk...........kk','kfk.........kfk','.kfffkkkkkfffk.', '..kffkrrrkffk..',
      '..kfwfffffwfk..','..kfwwfffwwfk..','...kffffffkk...', '....kkkkkk.....'], -7,-17)
    draw(['...kkkkkkkk...','.kkahhhhhaakk.','kaaakggkaaaaak','.kkkkkkkkkkkk.'], -6,-21)
  } else if (job === 'logger') {
    draw(['....kkkkkk....','..kkrtrrrrkk..','.krtrrrrtrrrk.','krtrtrtrtrtrrk','krrrrrrrrrrrbk','.kkkkkkkkkkkk.'], -7,-22)
    draw(['kbbk.....kk','kbbbfbbfbbk','.kbbmmmbbk.','..kbbbbbk..','...kkkkk...'], -5,-13)
  } else if (job === 'porter') {
    draw(['...kkkkkkkk..','..kaaaaaaaak.','.kyaaaaaaaaak','kaaakkkkkkkkk','kak..........','kk...........'], -6,-21)
  } else {
    draw(['.....kkkkkk..','...kkaaaaaak.','..kaaaaaaaahk','.kaaaahhhhhhk','kaaaakkkkkkkk',
      'kaahk........','kaak.........','kak..........','.k...........'], -7,-21)
  }

  const hand = (x:number,y:number) => {
    rect(g, ink, x-2, y-2, 5, 5)
    rect(g, skin, x-1, y-1, 3, 3)
    rect(g, pal.y, x-1, y-1, 2, 1)
  }
  if (working) {
    const x = [5,6,5,7,7,7,6,5][i], y = [-8,-10,-13,-12,-7,-7,-7,-8][i]
    const dx = [6,3,-4,4,7,7,7,6][i], dy = [-6,-10,-14,-10,0,0,-2,-5][i]
    shaft(g, x, y, dx, dy, p.t)
    if (tool === 'pick') draw([
      '....kkkkk....','..kkiwwwikk..','.kisssssssik.','kikkkktkkkkik','kk....k....kk',
    ], x+dx-6, y+dy-2)
    else draw(job === 'logger' || job === 'orc'
      ? ['...kkk.', '.kkiwik', 'kssiwik', '.kkiwik', '...kkk.']
      : ['.kkkkkk.', 'kiwwwwik', 'kssssssk', '.kkkkkk.'], x+dx-3, y+dy-2)
    hand(x,y)
    if (i === 4 && job === 'smith') for (const x of [9,13,17]) rect(g, p.y, x, x===13?-13:-10, 1, 2)
  } else if (tool === 'push') {
    shaft(g, -4, -9, 11, 1-lift, coat)
    hand(8,-8-lift)
  } else if (pose === 'loaded') {
    if (job === 'logger' || job === 'porter')
      stamp(g, ['.kkkkkkkkkkkkkk.', 'kyttbbttttbbtyyk', 'kmmmbbmmmmbbmymk', 'kbbbkbbbbbkbbbtk', '.kkkkkkkkkkkkkk.'], -5, -9, p)
    else if (job === 'farmer')
      draw(['.yy....y.', '..tyy.yty', '..yttyty.', '...yttt..', '...kbkk..', '...tym...'], 1, -12)
    else stamp(g, fruit, 1, -11, p)
    hand(0,-6)
  } else if (pose === 'greet') {
    const y = -12+rhythm[i]
    shaft(g, 5, -9, 4, y+9, coat)
    hand(9,y)
  } else {
    const x = -4-stride, y = -6-Math.abs(stride)
    shaft(g,-5,-10,x+5,y+10,coat)
    hand(x,y)
    if (fleeing) {
      shaft(g,4,-10,4,2-stride,coat)
      hand(8,-8-stride)
    }
  }
  g.restore()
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

// A four-spoke wheel looks the same after any quarter turn. Advance it
// three quarters per gait cycle so the hooves and wheel track the same road.
export function teamPose(dir: number, travel: number, moving: boolean, elephant = false) {
  const dx = Math.cos(dir), dy = Math.sin(dir)
  const angle = Math.atan2(dy * TILT, dx)
  const view = Math.abs(dx) < .52 ? Math.sign(dy) : 0
  const reach = elephant ? (view ? 36 : 49) : view ? 29 : 42
  const stride = moving ? Math.floor(travel * 8 / (9 * Math.PI)) & 7 : 8
  return { view, flip: !view && dx < 0, stride, angle, hx: reach * Math.cos(angle), hy: reach * Math.sin(angle) }
}

// Four-frame scenes and portraits still use the original entry point.
export function horse(g: Brush, frame: number, view: number) {
  draftHorse(g, frame ? frame * 2 : 8, view)
}

export function draftHorse(g: Brush, stride: number, view: number) {
  const still = stride === 8
  const bob = still ? 0 : [1,0,0,1][stride & 3]
  const sway = still ? 0 : Math.round(2 * Math.sin(stride * Math.PI / 4))
  oval(g, soil, 0, 0, view ? 9 : 16, 3)
  // Opposite diagonals share a beat. The planted hoof travels back with
  // the ground, then folds under the knee on the return stroke.
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const phase = (stride + (side === end ? 4 : 0)) & 7
    const step = still ? end * 1.5 : [7,4,0,-4,-7,-5,-1,4][phase]
    const lift = still ? 0 : [0,0,0,0,0,3,5,3][phase]
    const near = view ? end === view : side > 0
    const hip = view ? side * (near ? 3 : 6) : end * 7 + side
    const toe = hip + (view ? 0 : step)
    const ground = (near ? 0 : view ? -4 : -1) + (view ? view * step * .32 : 0)
    const y = ground - lift
    const knee = hip + (view ? 0 : step * .48 + (end > 0 ? 1 + lift * .58 : -1))
    const color = near ? p.m : p.b
    shaft(g, hip, -12 - bob, knee - hip, 5 - lift * .6, color)
    shaft(g, knee, -7 - lift * .6 - bob, toe - knee, y + 6 + lift * .6 + bob, color)
    rect(g, p.k, toe - 1, y - 2, 4, 3)
    rect(g, near ? p.t : p.m, toe, y - 2, 2, 1)
  }
  g.save()
  g.translate(0, -bob)
  if (view) {
    oval(g, p.k, 0, -13, 8, 8)
    oval(g, p.b, 0, -13, 7, 7)
    oval(g, p.m, 0, -15, 7, 5)
    rect(g, p.t, -5, -18, 10, 2)
    rect(g, p.k, -7, -12, 15, 3)
    rect(g, p.y, -6, -11, 13, 1)
    if (view < 0) {
      stamp(g, ['kk.......kk','ktk.kkk.kmk','kmmkbbbkmmk','.kmbbbbbmk.','.kbbbbbbbk.',
        '.kkbbmbbkk.','..kbmmmbk..','..kkbmbkk..','...kkbkk...'], -5, -26, p)
      shaft(g, 0, -12, sway, 7, p.b)
      rect(g, p.k, sway - 1, -6, 3, 3)
    } else {
      stamp(g, ['kk.......kk','ktk.kkk.ktk','kmmkbbbkmmk','.kbbbtbbbk.','.kmttyttmk.',
        '.kwkmtmkwk.','.kmmmtmmmk.','..kmyyymk..','..kyyyyyk..','..kwwwwwk..','..kwkbkwk..','...kkkkk...'], -5, -26 + bob, p)
    }
  } else {
    shaft(g, -8, -15, -7, 1, p.b)
    shaft(g, -15, -14, -5, 6 + sway, p.b)
    rect(g, p.b, -19, -10 + sway, 3, 3)
    oval(g, p.k, 0, -13, 12, 7)
    oval(g, p.b, 0, -13, 11, 6)
    oval(g, p.m, 0, -14, 11, 5)
    oval(g, p.t, -6, -17, 4, 1)
    shaft(g, 6, -13, 4, -10, p.m)
    for(let i=0;i<5;i++) shaft(g, 4+i, -17, 4, -7, i<2?p.b:i===4?p.t:p.m)
    stamp(g, ['...kk..k.......','..ktkktmk......','..ktmtmtkk.....','.kbmtttmtmkk...',
      'kbmmmwkmmtmtk..','kbbmmkkymyymtk.','kbbmmmbyyymmmmk','.kbmmmbkbywwwkk',
      '..kmmmk.kbwkwk.','...kmk...kkkk..'], 8, -30 + (still ? 1 : bob), p)
    // Padded breast collar and the bright brass buckle on the near trace.
    shaft(g, 5, -18, 3, 9, p.b)
    shaft(g, -9, -11, 17, -1, p.t)
    rect(g, p.k, 4, -14, 5, 5)
    rect(g, p.y, 5, -13, 3, 3)
    rect(g, p.w, 6, -13, 2, 1)
    shaft(g, 8, -12, 9, -10 + (still ? 1 : bob), p.y)
  }
  g.restore()
}

function wheel(g: Brush, x: number, frame: number) {
  const y = -6
  oval(g, p.k, x, y, 6, 6)
  oval(g, p.t, x, y, 5, 5)
  oval(g, p.b, x, y, 4, 4)
  for (let i = 0; i < 4; i++) {
    const a = (i + frame * 3 / 8) * Math.PI / 2
    for (let j = 2; j <= 4; j++)
      rect(g, p.y, x + j * Math.cos(a), y + j * Math.sin(a), 1, 1)
  }
  oval(g, p.k, x, y, 2, 2)
  rect(g, p.i, x - 1, y - 1, 3, 2)
  rect(g, p.w, x, y - 1, 1, 1)
}

export function seated(g: Brush, job: Job, x: number, y: number, frame: number, scale = 1) {
  g.save()
  g.translate(x, y)
  g.scale(scale, scale)
  g.beginPath()
  g.rect(-12, -23, 24, 23)
  g.clip()
  g.translate(0, 8)
  person(g, job, 'idle', frame & 7)
  g.restore()
}

export const wagonScale=1.32
export function wagon(g: Brush, kind: FrontierWagon['kind'], frame: number, view: number, loaded = true, driver:Job|false='grocer') {
  const trade = kind === 'trade', torn = kind === 'refugees'
  const tarp = torn ? '#c29279' : '#fff1bd'
  const width = view ? 21 : 31, x = -Math.floor(width / 2)
  oval(g, soil, 0, 0, -x + 4, 4)
  g.save()
  g.translate(0, -(frame % 4 === 2 ? 1 : 0))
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
    if(view<=0)seated(g, 'baker', cx + (view ? 0 : 2), -13, frame+2, 1/wagonScale)
  } else if (loaded) {
    stamp(g, ['.kkkkkkkk.', 'kytttttttk', 'kmybbbybmk', 'kbmybybmmk', 'kmbbybbtmk', 'kttytyttmk', 'kkkkkkkkkk'], x + 1, -21, p)
    stamp(g, fruit, x + 2, -26, p)
    stamp(g, ['..kk....', '.kyykk..', 'kyyttyk.', 'ktyyyytk', 'ktttttmk', 'kkkkkkkk'], x + 10, -20, p)
  }
  if (view >= 0 && driver) seated(g, driver, view ? 3 : 9, -13, frame, 1/wagonScale)
  rect(g, p.k, x - 1, -13, width + 2, 8)
  rect(g, p.t, x, -12, width, 2)
  rect(g, p.m, x, -10, width, 2)
  rect(g, p.b, x, -8, width, 2)
  for (let j = x + 2; j < -x; j += 7) rect(g, p.y, j, -12, 1, 4)
  g.restore()
  if (view) {
    for (const i of [-1, 1]) {
      rect(g, p.k, i * 11 - 2, -13, 5, 14)
      rect(g, p.b, i * 11 - 1, -12, 3, 12)
      for (let j = 0; j < 3; j++) rect(g, p.t, i * 11 - 1, -12 + (j * 4 + 8 + view * frame) % 12, 3, 1)
    }
  } else for (const i of [-9, 9]) wheel(g, i, frame)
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
  const size = 48, cols = 23
  const sheet = canvas(size * cols, size * cols)
  const source = Texture.from(sheet.canvas).source
  source.scaleMode = 'nearest'
  let n = 0
  function cell(paint: (g: Brush) => void, pivot = 36) {
    const x = n % cols * size, y = Math.floor(n++ / cols) * size
    sheet.save()
    sheet.beginPath()
    sheet.rect(x, y, size, size)
    sheet.clip()
    sheet.translate(x + size / 2, y + pivot)
    paint(sheet)
    sheet.restore()
    return new Texture({ source, frame: new Rectangle(x, y, size, size) })
  }
  const frames = (draw: (g: Brush, i: number) => void) =>
    [0, 1, 2, 3].map(i => cell(g => draw(g, i)))
  const poses = new Map<Job, Record<Pose, Texture[]>>()
  for (const job of Object.keys(aprons) as Job[]) {
    const cycle = (pose:Pose) => Array.from({length:8}, (_,i) => cell(g => person(g, job, pose, i)))
    poses.set(job, {
      walk: cycle('walk'), idle: cycle('idle'), loaded: cycle('loaded'),
      work: cycle('work'), flee: cycle('flee'), greet: cycle('greet'),
    })
  }
  const trot = (paint:(g:Brush,i:number)=>void) =>
    Array.from({length:9},(_,i)=>cell(g=>paint(g,i)))
  const teams = [-1, 0, 1].map(view => ({
    horse: trot((g, i) => draftHorse(g, i, view)),
    trade: trot((g, i) => wagon(g, 'trade', i, view)),
    empty: trot((g, i) => wagon(g, 'trade', i, view, false)),
    settlers: trot((g, i) => wagon(g, 'settlers', i, view)),
    refugees: trot((g, i) => wagon(g, 'refugees', i, view)),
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
