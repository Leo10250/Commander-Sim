import { canvas, rect, stamp, type Brush } from './art'
import type { CompanyDye } from './companyArt'
import { playerColor } from './playerColors'

export type Dot = [number, number]
const ink = '#1a122e'
const ivory = { k: ink, h: '#803544', b: '#ce6535', g: '#ffb741', y: '#ffe58e', w: '#fffae1' }
const ember = { ...ivory,
  d: '#292055', s: '#293983', m: '#215bb1', l: '#268de0', a: '#37d8f1', t: '#c2fff7',
  u: '#281f67', v: '#343caf', z: '#3379e4', i: '#39beef',
}
const vesper = { ...ivory,
  d: '#481536', s: '#7a193a', m: '#b7213a', l: '#ec4033', a: '#ff8437', t: '#ffdc77',
  u: '#811e45', v: '#cd333d', z: '#ff6835', i: '#ffae43',
}
const hatchling = { ...ivory,
  d: '#632449', s: '#933548', m: '#c85430', l: '#ff952b', a: '#ffce40', t: '#fff8a9',
  u: '#a63741', v: '#ea5e2d', z: '#ff9e2d', i: '#ffda57',
}
type Skin = typeof ember
// Both sets of scales include the head, wing bones and tail. Keep the
// ivory horns and copper breastplates distinct from the gold scales.
const companySkins: Record<CompanyDye,Skin> = {
  0: {...ember,z:playerColor(0).base},
  1: { ...ivory,
    d:'#492735', s:'#86501f', m:'#d59b12', l:playerColor(1).base, a:playerColor(1).light, t:'#ffffdf',
    u:'#683629', v:'#ad6914', z:'#efb414', i:playerColor(1).base,
  },
  shared: {...ember,z:playerColor(1).base,i:playerColor(1).light},
  neutral: hatchling,
  enemy: vesper,
}

// Integer scanlines also keep the torn edges of the nest rocks sharp.
export function sail(g: Brush, color: string, points: Dot[]) {
  const ys = points.map(q => q[1])
  const bottom = Math.max(...ys)
  for (let y = Math.min(...ys); y < bottom; y++) {
    const edges: number[] = []
    for (let i = 0; i < points.length; i++) {
      const [x1, y1] = points[i], [x2, y2] = points[(i + 1) % points.length]
      if ((y1 <= y) !== (y2 <= y)) edges.push(Math.round(x1 + (x2 - x1) * (y - y1) / (y2 - y1)))
    }
    edges.sort((a, b) => a - b)
    for (let i = 1; i < edges.length; i += 2) rect(g, color, edges[i - 1], y, 1 + edges[i] - edges[i - 1], 1)
  }
}

function stroke(g: Brush, color: string, width: number, ...path: Dot[]) {
  for (let j = 1; j < path.length; j++) {
    const [x, y] = path[j - 1], dx = path[j][0] - x, dy = path[j][1] - y
    const n = Math.max(1, Math.abs(dx), Math.abs(dy)), r = width >> 1
    for (let i = 0; i <= n; i++) rect(g, color, x + dx * i / n - r, y + dy * i / n - r, width, width)
  }
}

const mix = ([x,y]: Dot, [u,v]: Dot, t: number): Dot =>
  [Math.round(x + (u-x)*t), Math.round(y + (v-y)*t)]

// The wrist leads the downstroke. The long outer finger follows later
// than the little finger so that the wing twists through the turn.
function wingJoints(angle: number, far: boolean, fallen: boolean): Dot[] {
  if (fallen) return far
    ? [[65,47],[61,54],[83,44],[88,55],[78,61],[68,62]]
    : [[24,53],[43,54],[5,55],[9,69],[24,74],[42,73]]
  const drop = (delay: number) => (1 - Math.cos(angle - delay)) / 2
  const wrist = drop(0)
  return far ? [
    mix([63, 10], [67, 45], wrist), mix([57, 25], [61, 47], wrist),
    mix([84, 7], [80, 47], drop(.49)), mix([86, 17], [76, 53], drop(.34)),
    mix([79, 24], [68, 58], drop(.24)), mix([69, 33], [63, 60], drop(.13)),
  ] : [
    mix([37, 11], [33, 47], wrist), mix([46, 32], [43, 54], wrist),
    mix([5, 12], [5, 54], drop(.49)), mix([3, 28], [5, 69], drop(.34)),
    mix([12, 39], [16, 82], drop(.24)), mix([25, 47], [34, 85], drop(.13)),
  ]
}

function wing(g: Brush, c: Skin, angle: number, far: boolean, fallen: boolean) {
  const base: Dot = far ? [55, 48] : [47, 49]
  const [joint,elbow,...fingers] = wingJoints(angle,far,fallen)
  fingers.push(base)
  const [x,y] = joint
  const ridge: Dot = mix(joint, fingers[0], .48)
  ridge[1] -= far ? 3 : 6
  const edge: Dot = mix(ridge, fingers[0], .6)
  edge[1] -= 2
  const knuckles = fingers.map((p,i) => {
    if (i===0) return ridge
    if (i===4) return elbow
    const k = mix(joint,p,.53)
    k[0] += far ? 2 : -2
    k[1]--
    return k
  })
  for (let i = 0; i < 4; i++) {
    const a = fingers[i], b = fingers[i+1], ka = knuckles[i], kb = knuckles[i+1]
    const bend = mix(mix(a,b,.5),joint,i === 3 ? .29 : .255)
    const end = mix(mix(b,bend,.55), joint, .03)
    const start = mix(mix(a,bend,.55), joint, .03)
    const root = mix(joint,bend,.16)
    sail(g,far ? c.d : c.u,[joint,ka,...(i===0?[edge]:[]),a,start,bend,end,b,kb])
    sail(g,far ? c.u : c.v,[root,ka,mix(a,ka,.31),start,bend,end,mix(b,kb,.5),mix(kb,root,.3)])
    sail(g,far ? c.v : c.z,[mix(root,ka,.35),mix(ka,a,.43),start,bend,mix(end,bend,.54),mix(kb,bend,.2)])
    if (!far) {
      sail(g,c.i,[mix(ka,a,.16),mix(a,start,.57),mix(start,bend,.95),mix(ka,bend,.45)])
      stroke(g,c.i,1,mix(ka,root,.32),mix(ka,bend,.38))
    }
    stroke(g,ink,2,a,start,bend,end,b)
  }
  for (let i = 1; i <= 3; i++) {
    const end = fingers[i], mid = knuckles[i]
    stroke(g,ink,4,joint,mid)
    stroke(g,ink,3,mid,end)
    stroke(g,far ? c.d : c.s,2,joint,mid)
    stroke(g,far ? c.m : c.l,1,joint,mid,end)
    if (!far) {
      stroke(g,c.a,1,mix(joint,mid,.25),mix(mid,end,.29))
      const [u,v] = end
      stamp(g,['..kyk','.kwgk','kygk.', 'kkk..'],u-2,v-1,c)
    }
  }
  // The elbow sits above the web. Let the arm taper from shoulder to tip.
  for (const [width,tone] of [[9,ink],[7,far ? c.d : c.s],[5,far ? c.s : c.m]] as const) {
    stroke(g,tone,width,base,elbow,joint)
    stroke(g,tone,width-2,joint,ridge)
    stroke(g,tone,width-3,ridge,edge)
    stroke(g,tone,width-4,edge,fingers[0])
  }
  const shine = far ? c.m : c.a
  const side = far ? -1 : 1
  stroke(g,far ? c.m : c.l,3,[base[0]+side,base[1]-2],[elbow[0]+side,elbow[1]],[x+side,y-1])
  stroke(g,shine,2,[elbow[0]+2*side,elbow[1]-1],[x+side,y-2],[ridge[0],ridge[1]-1])
  stroke(g,far ? c.l : c.t,1,[x,y-2],[ridge[0],ridge[1]-2])
  stroke(g,shine,1,[ridge[0],ridge[1]-2],[edge[0],edge[1]-1],[fingers[0][0],fingers[0][1]-1])
  const [tipX,tipY] = fingers[0]
  if (far) {
    stamp(g,['.kk...', '.kyk..', '.kgk..', '.kbgk.', '..kbkk','..sdlm'],x-4,y-7,c)
    stamp(g,['mlskk..','sssdk..','ddkk...','kk.....'],tipX-1,tipY-2,c)
  } else {
    stamp(g,['..kkmm.','.kalsd.','kllsdk.','klskk..','kskk...','kk.....'],tipX-3,tipY-1,c)
    const [lx,ly] = mix(joint,elbow,.74)
    stamp(g,['..kk...','.kggk..','kwgbkm.','kghmlla','.ksmatl','..sdms.'],lx-4,ly-3,c)
    stamp(g,[
      '.........kk','........kwk','.......kwyk','......kwygk','.....kyggk.',
      '...kkkgbhk.','..kaatabhk.','.ktalllamk.','kalllmmmsk.',
      'kaammsmdk..','.kssdddk...','..kkdk.....',
    ],x-5,y-10,c)
    stamp(g,[
      '...malsssk..','...lsmllamk.','..lallsmlmk.','.smlaaallmk.',
      'dsssmlmlmsk.','kddsmmlmsdk.','..kddssddk..','....kkdk....',
    ],base[0]-6,base[1]-3,c)
  }
}

function tail(g: Brush, c: Skin, angle: number) {
  // Cross-sections of a curved tail, with the blade trailing the beat.
  const edge: Dot[] = [], belly: Dot[] = []
  for (let i=0; i<=15; i++) {
    const t=i/15, u=1-t
    const x=Math.round(39*u**3 + 3*25*u*u*t + 3*12*u*t*t + 6*t**3)
    const y=Math.round(52*u**3 + 3*77*u*u*t + 3*73*u*t*t + 57*t**3 + 4*t*Math.sin(angle-4*t))
    const theta=2.1*t-1
    const r=7-5.3*t, nx=Math.round(r*Math.sin(theta)), ny=Math.round(r*Math.cos(theta))
    edge.push([x+nx,y-ny])
    belly.push([x-nx,y+ny])
  }
  const strip = (t:number) => edge.map((p,i) => mix(p,belly[i],t))
  sail(g,c.d,[...edge,...belly.slice().reverse()])
  sail(g,c.b,[...strip(.75),...belly.slice().reverse()])
  sail(g,c.m,[...edge,...strip(.57).reverse()])
  sail(g,c.l,[...edge,...strip(.27).reverse()])
  stroke(g,ink,2,...edge)
  stroke(g,ink,2,...belly)
  for (const i of [5,7,9,11,13]) {
    const [x,y] = edge[i]
    stamp(g,['k....','kyk..','kygk.','.kbhk','.smlm','..las'],x-2,y-4,c)
  }
  const [x,y] = mix(edge[15],belly[15],.5)
  stamp(g,[
    '......k.....','.....kwk....','...kkwyk....','..kywygk....','.kyyggbk..k.',
    'kygbblk..kyk','kgblllakygk.','kmlttlllgk..','.kmllddkk...','.kssmsk.....',
    '..kdsmk.....','...ksmlk....','...ksslk....','....kddk....',
  ],x-5,y-11,c)
}

// Sweep the far talons forward under the chin. The closer pair curl
// inward so all four feet still read separately at battlefield scale.
const foreleg = [
  '....kkkmmllllmmsk.....',
  '...ksmmlaaatallmsk....',
  '..ksmlatalllllmssk....',
  '..kmlallllmmmmssdk....',
  '.kslllmllmmslsddk.....',
  'kdsmmmsmmssmmddk......',
  'kdssmmssdddsllsk......',
  'kdmddssddkksmmmk......',
  '.kdmddddk.kdsmlmk.....',
  '..kssdkk...kdsmllk....',
  '...kkk......ksmalmkk..',
  '.............kmlaalmmk',
  '............kmlallmgyk',
  '...........kallmlgkkwk',
  '...........kmmggkyk.k.',
  '...........khkykkwk...',
  '...........kykk..k....',
  '...........kwk........',
  '............k.........',
]
const haunch = [
  '...........kkkkkkk....',
  '........kkksmmlllmkk..',
  '......kksmlaataalllmk.',
  '.....ksmlaalmmllmmmlmk',
  '....ksmllmmsmmsmsssllk',
  '...kdsmmmssmlmmssddmmk',
  '..ksssssddssmmsddddssk',
  '.ksmmmddkkddssddddddk.',
  'ksmlmsdk..kkddddddkk..',
  'kllmsdk.....kkkkkk....',
  'kmmsskkk..............',
  '.ksmlaaakkk...........',
  '..kdsmmlllmkk.........',
  '...kkssmmlllakkk......',
  '.....kkdmlmlmlgyk.....',
  '.......kllkmggkwk.....',
  '.......kggkkyyk.k.....',
  '.......kyyk.kw........',
  '........kwk..k........',
  '.........k............',
]
function body(g: Brush, c: Skin, angle: number, fallen: boolean) {
  const reach = Math.round(2*Math.sin(angle-.4))
  const shade = { ...c, a:c.m, t:c.l, l:c.s, m:c.d, s:c.d, g:c.b, w:c.g, y:c.g }
  stamp(g,foreleg,60-reach,46,shade)
  stamp(g,haunch,31+reach,48,shade)
  tail(g,c,angle)
  // Shoulder, waist, then the curve from the saddle up to the cheek.
  const droop = fallen ? 15 : 0
  sail(g,ink,[[26,59],[30,47],[38,41],[51,43],[57,41],[63,32+droop],[74,28+droop],[82,35+droop],
    [80,43],[75,46],[71,57],[65,64],[55,67],[42,63],[35,60]])
  sail(g,c.d,[[28,58],[31,48],[38,42],[51,44],[58,42],[64,33+droop],[73,29+droop],[80,36+droop],
    [78,43],[73,46],[70,56],[65,62],[55,66],[43,62],[35,59]])
  sail(g,c.s,[[31,51],[37,43],[51,44],[59,41],[64,34+droop],[76,32+droop],[77,43],[69,53],
    [61,61],[54,63],[46,59],[40,57]])
  sail(g,c.m,[[31,51],[36,43],[51,44],[59,40],[64,33+droop],[73,31+droop],[69,44],
    [62,51],[55,56],[36,52]])
  sail(g,c.l,[[33,49],[37,43],[51,44],[59,40],[65,33+droop],[70,32+droop],[65,42],[55,49],[42,47]])
  stamp(g,[
    '....kkkllllmll...', '..kkalaataallmm..', '.klallllmlmmsmms.',
    'klalmmlmssmlmssmm', 'lsmmmlmmlmmssmmsd', 'ssmsmlmssmsmlssd.',
    'sdsssmssdssmssd..','dddssdddssddd....',
  ],32,42,c)
  if (!fallen) {
    stamp(g,[
      '.....................smmll', '..................mmlllam.',
      '................smlaallmsd','..............mlallmlmmss.',
      '............mlatlmmdsmsd..','..........mlaalmmsmllmd...',
      '........lllmlmsmlllmmds...','..allmlaamssmmalsmsmds....',
      'mlllmmllmsmlallsmlmmsd....','sssmsssmmllmmsmllmmsd.....',
      'ddssmmlmmsmsmlmmmmsd......','..dssmssssdmmsssss........',
    ],45,42,c)
    stamp(g,[
      '......kk..........','......kgkkk.......','.......kygbkk.....','........kbbhlmlaal',
      '....kkkkkksmlatall','....kwyggkbmlallmm','.....kygbhmllmmals','......khhmlallmmsd',
      '..kkkkksmlalmsmmld','..kyggksmllmsalsdd','...kbbhmlallmlsdd.','....ksmllmmsmsd...',
      '.kkksmmmllslls....','.kbhmmmsmlmsd.....','..smmmlsmmsd......',
    ],54,31,c)
    // Overlapping plates narrow around the throat, widening at the breast.
    stamp(g,[
      '.............dhbgkk.','............dhbgyk..','...........dhbggykk.',
      '..........dhyggbbk..','.........dhbggyyk...','........dhbgwwwyk...',
      '........dgggbbbk....','.......dhbggyyyk....','.......dbgywwwyk....',
      '......dhggggbbk.....','......dbbbggyyk.....','.....dhbgyywwyk.....',
      '.....dbggggyyk......','....dhbbbbbbk.......','....dhggyywwk.......',
      '...dhbggyyyk........','...dbggggbk.........','..dhbbhhbk..........',
      '..dbggggk...........','.dhbbggk............','dhbbgkk.............',
      'hbbkk...............','kkk.................',
    ],59,42,c)
  }
  stamp(g,[
    '.......m.laa......','...laamlmmllssml..','aaalmmsmmssmsllm..','mmsmmmlmmdmmsmm...',
    'mmdsmmsdmsdsssd...', '.ssddsssddssdd....','..ddsddbdddhdhbhhh',
    '...dhbggbhbggbbggg','....dhbghbbggbhbgg','.....ddhhbbbhhhbbb','......dddddddddhdh',
  ],42,53,c)
  stamp(g,haunch,24-reach,51+(fallen?1:0),c)
  stamp(g,foreleg,51+reach,53+(fallen?1:0),c)
}

function head(g: Brush, c: Skin, open: boolean, young: boolean, fallen: boolean) {
  const dy = fallen ? 22 : 0
  if (!young) {
    // The two swept horns frame the forehead. The farther one stays in shade.
    stamp(g,[
      'kk..............','kyk.............','kgyk............','.kgyk...........',
      '.kbgykk.........','..kbggykk.......','..khbbgygkkk....','...khhbbggyykk..',
      '....kkhbbggbbgk.','......kkhbbgggbk','........khbbbhhk','.........khhhdk.',
    ],74,14+dy,c)
    stamp(g,[
      'k.....................','kwk...................','kywk..................',
      '.kywkk................','.kgywwkk..............','..kgyywwkkk...........',
      '...kgggywwwkkkk.......','....kbbgggywwwwkkk....','.....khbgggggyywwwkk..',
      '......kkhbbgggbggyywk.','........kkhhbbgbbggggk','..........kkkhhbbgbbgk',
      '.............kkhhbbhhk','...............kkhhdk.',
    ],60,16+dy,c)
  } else {
    stamp(g,['..kk.......kk..','..kwk.....kwyk.','..kywkk...kyygk','...kgyykk..kgbk','....kbggbk.khhk','.....khhkk..kk.'],70,21+dy,c)
  }
  // Lower jaw pivots around the cheek. The jet starts at (95, 44).
  if (open) {
    stamp(g,[
      'kkkdddddddddddddddddkk..','kdhhbbbgggyyygggggbhhkk.',
      'khhbbbgggyywwwwwwwwwggbk','khhbbgggyyyywwwwwwwwyygg',
      'kdhhbbggggyywwwwwwyygggb','ksdhhhbbgggggyyyyygggbk.',
      'kksddhhhbbbbbbbbbbbkkk..','.kkssdhhhhhhhhhhkkk.....',
      '...kkkddhhhhhhhkk.......','......kkkkkkkkk.........',
    ],78,40+dy,{ ...c, h:'#ad1b34', b:'#fc4b17', g:'#ff9822', y:'#ffdb48' })
  } else rect(g,ink,91,41+dy,11,1)
  stamp(g,[
    '............kwk...kwk....','kkk........kwyk..kwyk....','kdssddddddkbhhkkkkhgkkkk.',
    'kmsmmmmssdhgggyyyyyyggbk.','ksmlllmmmsdhbbbbbbbbhhk..','.kdsmmlmmssmlmmmssssdkk..',
    '..kkdssssssdddddddkkk....','....kkkkkkkkkkkkkk.......',
  ],77,(open?45:40)+dy,c)
  stamp(g,[
    '....................kkkkk...................',
    '.............kkkkkkklattak..................',
    '..........kkkmlllallaallamk......k..........',
    'kkk....kkklslaattallmllallk.....kwk.........',
    'kllkkkklllallllmllaaatalllmk....kwk.........',
    '.kaallaaalmmmsmmlmmlllaaaalk...kyyk.........',
    '..kmlmllmsmdssmssslmlaalllamkkkkygk.........',
    '...ksmmmddmmllllaaallmmllalllllggbk..kkk....',
    '.kkkssmmmlaatttlaaaalllllsslaatlaaakkatak...',
    'klaattallmmmlllmmllaattallmsmllaaaalaallk...',
    '.ksmlllmmdssmmkkkkkmmllaamlmmmmlmmskkmllmk..',
    '..kkssssdmllmdkwyygkkkmmlmlllllmmmdkkkssmk..',
    '....kdssmlaalmdkwyygkggkkssmmmmmmmmmmmssk...',
    '...kkmlaaallmmsdkyygkggkdssssssdddddddddk...',
    '.kkmllaallmddsssddkkkkkdssmmlmddkkkkkkkk....',
    'kammlmmssdmmlllaallsddmmmlmsskkwykbgkywk....',
    '.kkssdkkdsmmlaaaattaalllmssdk.kyyk.kkwk.....',
    '...kkkdsssdssmmlllaaammmssdk..kwk....kk.....',
    '....kdsmmlmssddssmmssdddkk....kk............',
    '...kdmlmmssddkkddddddkkk....................',
    '..kmmssddkkk...kkkkkk.......................',
    '.kssddkkk...................................',
    '.kkkkk......................................',
  ],64,25+dy,c)
  if (young) stamp(g,[
    '.kkkkkk...','kkwwggkk..','kwwykkgkk.','kwggkkgkk.','kgggkkgkk.',
    '.kgggggk..','..kkkkk...',
  ],79,34+dy,c)
  if (fallen) stamp(g,['dsssdssssdd','skkdsssssks','dkkkkkkkkdd','ssddddsssss'],79,35+dy,c)
}

const poses = new Map<Skin, HTMLCanvasElement[]>()

export function dragon(friendly: boolean, frame: number, open: boolean, fallen=false, newborn=false, dye?:CompanyDye) {
  // Neutral roosts keep their original hatchling colours into adulthood.
  const c = !friendly ? vesper : dye!==undefined ? companySkins[dye]
    : fallen ? vesper : newborn ? hatchling : ember
  let tiles = poses.get(c)
  if (!tiles) poses.set(c,tiles=[])
  // Ordinary flight uses twelve poses. Mounted flight also samples thirds.
  const index = (Math.round(frame * 3) % 36 + 36) % 36
  const slot = fallen ? 4*36 : index + 36*(2*Number(newborn) + Number(open))
  const ready = tiles[slot]
  if (ready) return ready
  const g = canvas(110,90)
  const a = fallen ? Math.PI : index*Math.PI/18
  wing(g,c,a,true,fallen)
  body(g,c,a,fallen)
  wing(g,c,a,false,fallen)
  head(g,c,open && !fallen,newborn && !fallen,fallen)
  tiles[slot] = g.canvas
  return g.canvas
}
