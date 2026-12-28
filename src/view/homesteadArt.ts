import { Rectangle, Texture } from 'pixi.js'
import type { Style } from './homestead'
import { canvas, colors, lights, oval, rect, stamp, type Brush } from './art'
import { tile as frame, wayfinding } from './roadArt'

// Unflagged cottages use a softer outline than an interactive post. Little
// details in the eaves inherit a completed family, never a pending choice.
const timber = {
  k: '#503935',
  b: '#85533e',
  r: '#ae693a',
  l: '#deb471',
  h: '#ffe29b',
  w: '#ffefb9',
  s: '#735957',
  g: '#9c8d7c',
  v: '#c5b394',
  d: '#345e64',
  a: '#72c5c0',
  x: '#789242',
  p: '#4f7033',
  j: '#aec851',
  f: '#f5a44a',
  u: '#cad757',
  t: '#ca7847',
  y: '#fbce57',
}
const shade = '#33563569'
const tile = [
  ['#7e4139', '#b95a36', '#d77a41', '#f3a460'],
  ['#665243', '#a96d3d', '#c58c47', '#ffd06f'],
  ['#664445', '#994a3d', '#c76042', '#f78d50'],
]
const industrial = ['#452a35', '#902e1d', '#c6501d', '#ffc057']
const arcane = ['#362e69', '#6747a0', '#8962d9', '#76fdfe']
const savage = ['#704536', '#995236', '#c08452', '#f8c670']
const moss = ['#3e5146', '#4c7253', '#65916a', '#b5c879']

function shelter(g: Brush, s: Style) {
  oval(g, shade, -1, 1, 15, 5)
  // Round hide shelter with a tied ridge and draped entrance.
  stamp(
    g,
    [
      '.........bk.kb.........',
      '..........kbk..........',
      '.........blllb.........',
      '........blwhhlb........',
      '.......blwllhhlb.......',
      '......bblhhhwhllb......',
      '......blhhhhlhhllb.....',
      '.....blwhhhhlhhhllb....',
      '....blhhhhhlklhhhlrb...',
      '...blrhhlhlkkblhhlrrb..',
      '..blrhhhhhkkskblhllrb..',
      '..blhrhhlbkksskblhlrrb.',
      '.blrhhlhbkkskskblhhlrb.',
      'bllhhlhbkkskskskblhlrrb',
      'brlhlhbkkkkkkkkkblhlrrb',
      '.bbbbbb..rrrrr..bbbbbb.',
    ],
    -11,
    -15,
    timber,
  )
  rect(g, colors[s.s], -3, -12, 7, 2)
  rect(g, lights[s.s], 0, -12, 2, 1)
  for (const x of [-12, 12]) rect(g, timber.b, x, -2, 1, 4)
}

export function cottage(g: Brush, s: Style, variation: number, familyHome = false) {
  if (!s.era && !familyHome) return shelter(g, s)
  const { k, b, l, h } = timber
  // Some neighbours keep local materials. A baker, a tall clothier's
  // loft and the old green roof break up each new run of family workshops.
  const local = !s.family && (variation === 2 || variation === 3 || variation === 5)
  const loft = s.era >= 2 && (variation === 1 || variation === 4 || variation === 6)
  const tones =
    !s.family && variation === 3
      ? moss
      : local
        ? tile[variation % 3]
        : s.family === 'industry'
          ? industrial
          : s.family === 'arcane'
            ? arcane
            : s.family === 'savage'
              ? savage
              : tile[(s.seed + variation) % tile.length]
  const r = (c: string, x: number, y: number, w: number, d: number) => rect(g, c, x, y, w, d)
  const wide = variation % 2 === 0 || familyHome
  const eaves = wide ? 11 : 9
  const chimney = wide && s.family !== 'arcane'
  oval(g, shade, -2, 0, eaves + 5, 5)
  r(k, -eaves, -12, eaves * 2, 14)
  r(b, -eaves + 1, -11, eaves * 2 - 2, 12)
  r(l, -eaves + 2, -10, eaves * 2 - 3, 10)
  r('#f6cc8b', -eaves + 5, -10, eaves * 2 - 6, 9)
  // Timbers, shade under the roof, and lintels.
  for (const x of [-eaves + 2, -4, 3, eaves - 2]) r(b, x, -10, 1, 11)
  r('#be8250', -eaves + 2, -10, eaves * 2 - 3, 3)
  r(k, -3, -7, 6, 8)
  r(b, -2, -6, 4, 6)
  r(l, 0, -4, 1, 1)
  r('#c99c61', -3, 1, 7, 2)
  for (const x of [-eaves + 3, 4]) {
    const width = eaves - 6
    r(b, x, -7, width + 1, 6)
    r(k, x, -7, width, 5)
    if (!s.closed) {
      const light = familyHome ? lights[s.s] : s.era >= 2 ? '#ffcb61' : '#63a4a4'
      r(light, x + 1, -6, width - 1, 4)
      r(familyHome ? '#fffbe4' : h, x + 1, -6, width - 2, 2)
      if (wide) r('#704832', x + 2, -6, 1, 4)
      r(b, x, -4, width, 1)
    } else {
      r('#895e46', x, -6, width, 3)
      r(k, x, -5, width, 1)
    }
    r(l, x - 1, -2, width + 1, 1)
  }
  if (variation === 2 && !s.closed && !s.rebuilding) {
    for (let j = -4; j <= 4; j++) r(j % 2 ? '#d16340' : timber.w, j * 2 - 1, -10, 2, 3 + Math.abs(j % 2))
    stamp(g, ['..p..p..', 'pjj.ppj.', 'jffhjhj.', '.bbbbbk.', '.rlrlrb.'], 5, -2, timber)
  } else if (variation === 3) {
    r(timber.b, -7, -8, 15, 1)
    for (const x of [-6, -2, 2]) r(h, x, -8, 2, 1)
    garden(g, -12, 0)
  }
  if (loft) {
    r(k, -eaves, -21, eaves * 2, 12)
    r(b, -eaves, -18, eaves * 2, 8)
    r(l, -eaves + 2, -18, eaves * 2 - 4, 8)
    for (const x of [-6, -1, 4]) {
      r(k, x - 1, -18, 5, 7)
      r(s.closed ? b : '#ffc34d', x, -17, 3, 5)
      if (!s.closed) r('#fff3bb', x + 1, -17, 2, 3)
    }
    r(b, -eaves - 1, -12, eaves * 2 + 2, 3)
    r('#e1ab59', -eaves, -11, eaves * 2, 1)
    if (!s.closed)
      for (const x of [-6, 5]) {
        r('#839938', x - 2, -13, 5, 2)
        r('#f07656', x, -14, 2, 2)
      }
    g.translate(0, -9)
  }
  if (chimney) {
    r(k, -7, -22, 5, 10)
    r('#ad6241', -6, -21, 3, 8)
    r('#714638', -7, -20, 5, 1)
    r('#e9b884', -6, -22, 4, 1)
  }
  const rise = s.family === 'arcane' ? 16 : s.family === 'industry' ? 5 : loft ? 12 : local ? 9 : 8
  const overhang = eaves + 2
  for (let i = 0; i < rise; i++) {
    const edge = overhang - Math.floor((rise - i) * 0.55)
    const y = -10 - rise + i
    r(k, -edge - 1, y, edge * 2 + 2, 2)
    r(tones[1], -edge, y, edge * 2, 1)
    r(i % 3 === 0 ? tones[3] : tones[2], -edge + 4, y, edge * 2 - 6, 1)
    r(tones[0], -edge + 1, y, 2, 1)
    for (let x = -edge + 4 + (i % 2) * 2; x < edge - 1; x += 4) r(tones[1], x, y, 1, 1)
  }
  r(tones[0], -overhang, -11, overhang * 2, 2)
  r(k, -overhang - 1, -9, overhang * 2 + 2, 1)
  r(tones[3], -overhang, -11, overhang * 2, 1)
  for (const x of [-overhang, overhang - 3]) {
    r(tones[0], x, -10, 3, 3)
    r(tones[2], x, -10, 2, 2)
  }
  if (!s.rebuilding) {
    r(colors[s.s], -4, -10, 8, 2)
    r(lights[s.s], -2, -10, 4, 1)
  }
  if (loft) {
    for (let i = 0; i < 6; i++) {
      r(k, -i, -19 + i, 2 * i + 1, 3)
      r(tones[3], -i, -19 + i, 2 * i + 1, 1)
    }
    r(k, -3, -14, 7, 5)
    r(s.closed ? b : '#ffe195', -2, -14, 5, 4)
    r(b, 0, -14, 1, 4)
    r(tones[3], -3, -10, 7, 1)
  }
  if (local) return
  if (s.family === 'industry') {
    r(k, -10, -25, 7, 14)
    r('#616071', -9, -24, 5, 12)
    r('#ff9634', -10, -24, 7, 2)
    r(h, -9, -23, 3, 1)

    for (const x of [-8, -3, 4, 9]) {
      r('#5f4a3b', x, -13, 2, 3)
      r('#e3ac63', x, -13, 2, 2)
      r('#fff1b7', x, -13, 1, 1)
    }
    if (s.path === 'alien') {
      r('#383851', 5, -23, 1, 8)
      r('#814f4a', 3, -23, 5, 3)
      r(s.powered ? '#9afcf0' : '#96a2a0', 4, -24, 3, 3)
    } else if (s.path === 'modern') {
      for (const x of [4, 7]) {
        r('#343945', x, -21, 3, 6)
        r('#c5b994', x + 1, -20, 1, 5)
        r('#6a7076', x, -18, 3, 1)
      }
    }
  } else if (s.family === 'arcane') {
    for (let x = -8; x <= 8; x += 4) r('#f6c869', x, -12, 2, 2)
    const glow = s.powered ? '#84ffed' : '#938aa2'
    for (let i = -5; i <= 5; i++)
      r(glow, -3 + Math.floor(Math.abs(i) * 0.6), i - 23, 7 - Math.floor(Math.abs(i) * 0.6) * 2, 1)
    if (s.path === 'mythic') {
      for (const x of [-7, 7]) {
        r('#f1be72', x, -23, 2, 5)
        r('#f4d392', x + (x > 0 ? 1 : -2), -24, 3, 2)
      }
    } else {
      const n = s.path === 'magic' ? 5 : 3
      for (let i = -n; i <= n; i++) {
        const v = Math.floor((n - Math.abs(i)) * 0.7)
        r('#573868', -v - 1, -20 + i, v * 2 + 3, 1)
        r(i > 0 ? '#85c4d8' : glow, -v, -20 + i, v * 2 + 1, 1)
      }
    }
  } else if (s.family === 'savage') {
    for (let i = 0; i < 6; i++) r(timber.l, -9 + i * 3, -11, 2, 3 + (i % 2))
    const n = s.path === 'monster' ? 8 : 4
    for (const dx of [-1, 1])
      for (let j = 0; j < n; j++)
        r(
          j < n / 2 ? '#c8a37b' : s.path === 'monster' ? '#d9c3e2' : '#fff0bb',
          dx * (6 + Math.floor(j / 2)),
          -17 - j,
          2,
          2,
        )
    if (s.path === 'horde') r('#d84d32', -3, -20, 6, 4)
  }
  if (familyHome) {
    // The new household keeps its stained glass in every subsequent era.
    const beam = s.s ? '#b1532c' : '#30769c'
    const sky = s.s ? '#ffce54' : '#54f4ff'
    for (const x of [-8, 7]) {
      r(k, x - 4, -9, 9, 10)
      r('#f3c15c', x - 3, -10, 7, 10)
      r(beam, x - 3, -9, 7, 8)
      if (!s.closed) {
        r(sky, x - 2, -8, 5, 6)
        r('#fff4ad', x - 1, -7, 2, 4)
        r(beam, x, -8, 1, 6)
        r(beam, x - 2, -6, 5, 1)
        oval(g, sky + '44', x, -5, 9, 8)
        oval(g, sky + '49', x, 2, 6, 2)
      } else r(b, x - 2, -8, 5, 6)
    }
    // A small stained-glass gable over the door. The carved rising sun
    // repeats on the fixed cart, so the connection survives an era change.
    for (let j = 0; j < 6; j++) {
      r(k, -j - 1, -22 + j, 2 * j + 3, 3)
      r('#ffd47c', -j, -22 + j, 2 * j + 1, 1)
    }
    r(k, -5, -16, 11, 7)
    r(beam, -4, -16, 9, 6)
    r(s.closed ? b : sky, -3, -16, 7, 5)
    r('#f8be65', -5, -10, 11, 1)
    if (!s.closed) {
      r(timber.w, -1, -16, 3, 5)
      r('#fff7a9', -2, -15, 5, 2)
      oval(g, sky + '33', 0, -14, 7, 5)
      stamp(g, ['.f..j.f.', 'jfjjpjfj', '.ppjjpp.', '.bbbbbk.', '..rllr..'], -16, -3, timber)
    } else r(k, -3, -14, 7, 1)
  }
}

export function garden(g: Brush, x = 0, y = 0) {
  oval(g, shade, x, y, 10, 4)
  stamp(
    g,
    [
      '......jj.......',
      '..j..jjjpp..jj.',
      '.jjujffjjppjjup',
      'jffjphffjppfjpp',
      'pffppjjpupfftpp',
      '.ppkppjpppppkp.',
      '..kkbrrrrrkbk..',
      '...krrrlrrrk...',
      '....krbrbrk....',
    ],
    x - 7,
    y - 8,
    timber,
  )
}

export function laundry(g: Brush) {
  for (const x of [-11, 10]) {
    rect(g, timber.k, x, -11, 2, 12)
    rect(g, timber.h, x, -11, 1, 2)
  }
  for (let x = -10; x <= 10; x++) rect(g, timber.b, x, -8 - Math.floor((x * x) / 49), 1, 1)
  for (const [i, x] of [-8, -2, 4].entries()) {
    const y = -8 - Math.floor((x * x) / 49)
    rect(g, [timber.w, '#d27947', '#76af86'][i], x, y, 4, 5 + (i % 2))
    rect(g, '#784b31', x + 1, y - 1, 1, 2)
  }
}

export function well(g: Brush) {
  oval(g, shade, -1, 0, 11, 4)
  stamp(
    g,
    [
      '....kkkkkkkkk....',
      '...khhlllllllb...',
      '..bhrrrrrrrrrrb..',
      '.khrrgrrgrrgrrrb.',
      'kkkkkkkkkkkkkkkkk',
      '..blk...k...klb..',
      '..blbbbbbbbrblk..',
      '..blk...b...klk..',
      '..blk...b...klk..',
      '..bkkkkkkkkkkkb..',
      '.kgvvvgggvvvgggk.',
      'kgvkkdddddddkkggk',
      'kgkdddaaadddddkvk',
      'kgvkkdddddddkkvgk',
      'kggvvvkkkvvvggggk',
      '.kssggvvvggvggsk.',
      '..kkkkkkkkkkkkk..',
    ],
    -8,
    -15,
    timber,
  )
  rect(g, timber.b, 8, -8, 5, 6)
  rect(g, timber.l, 9, -7, 3, 4)
  rect(g, timber.k, 8, -5, 5, 1)
}

export function hearthCart(g: Brush, s: Style) {
  oval(g, shade, 1, 1, 16, 5)
  stamp(
    g,
    [
      '.....kkkkkkkkk.....',
      '...kwwwwwhhhhhk....',
      '..kwwhhlwhhhlllk...',
      '..kwlhhhlhhhlllk...',
      '.klhlhlhhhhllrlk...',
      '.krrrkkrrrrrrrrk...',
      '.kkkkkkkkkkkkkkk...',
      '.klrrllrrrrllrlkk..',
      '.kkkbbkkbkbkkkkkkk.',
      '..klbk....kblbk....',
      '..kbhk....kbhbk....',
      '...kk......kkk.....',
    ],
    -8,
    -11,
    timber,
  )
  rect(g, timber.b, -7, -20, 1, 16)
  rect(g, colors[s.s], -6, -20, 10, 7)
  rect(g, lights[s.s], -4, -20, 6, 5)
  rect(g, timber.w, -2, -19, 2, 3)
  rect(g, timber.w, -3, -18, 4, 1)
}
export function market(g: Brush, s: Style, grain = false, household = false) {
  oval(g, shade, -1, 0, 18, 6)
  for (const x of [-12, 10]) {
    rect(g, timber.k, x, -18, 3, 20)
    rect(g, timber.l, x + 1, -17, 1, 18)
  }
  rect(g, timber.k, -13, -6, 26, 8)
  rect(g, timber.r, -12, -4, 24, 4)
  rect(g, timber.h, -12, -4, 24, 1)
  if (household) {
    rect(g, timber.k, -10, -28, 2, 19)
    rect(g, timber.l, -10, -28, 1, 19)
    for (let i = 0; i < 8; i++) {
      const w = 14 - Math.min(i, 7 - i)
      rect(g, colors[s.s], -8, -27 + i, w, 1)
      rect(g, timber.h, -8 + w, -27 + i, 1, 1)
    }
    rect(g, lights[s.s], -7, -27, 12, 1)
    rect(g, timber.h, -6, -25, 5, 4)
    rect(g, timber.w, -5, -25, 2, 2)
  }
  if (s.rebuilding || s.closed) {
    for (let i = 0; i < 5; i++) rect(g, timber.b, -11 + 5 * i, -12, 3, 8)
    rect(g, timber.k, -13, -12, 26, 2)
    return
  }
  rect(g, timber.b, -13, -17, 26, 5)
  const fruit = [timber.u, timber.f, '#ef7549']
  for (let i = 0; i < 7; i++) {
    const x = -14 + i * 4
    rect(g, timber.k, x, -17, 4, 10)
    rect(g, i % 2 ? (grain ? '#ff9e50' : lights[s.s]) : timber.w, x, -16, 4, 5)
    rect(g, i % 2 ? (grain ? '#cc6542' : colors[s.s]) : timber.h, x, -12, 4, 4)
    rect(g, timber.l, x + 1, -9, 2, 1)
    rect(g, grain ? timber.y : fruit[i % 3], x + 2, -7, 3, 3)
    rect(g, timber.w, x + 2, -7, 1, 1)
  }
  for (const x of [-12, 7]) {
    rect(g, timber.k, x, -4, 6, 6)
    rect(g, timber.b, x + 1, -3, 4, 4)
    rect(g, timber.l, x, -2, 6, 2)
  }
  if (grain) for (let i = 0; i < 3; i++) rect(g, '#ffd154', 9 + i, -8 - i, 1, 5)
}

export function brazier(g: Brush) {
  oval(g, '#947241', 0, 0, 10, 5)
  oval(g, '#664635', 0, 0, 8, 4)
  for (let i = 0; i < 8; i++) {
    const t = (Math.PI * i) / 4
    rect(g, timber.g, Math.cos(t) * 7 - 2, Math.sin(t) * 4 - 1, 4, 2)
  }
  stamp(g, ['...f..', '..ff.f', 'ffyf.f', 'fywyff', '.fff..'], -3, -5, timber)
}

export function workbench(g: Brush) {
  oval(g, shade, 0, 0, 19, 7)
  stamp(
    g,
    [
      '....b..........b....',
      '....b..........b....',
      '.kkkkkkkkkkkkkkkkkk.',
      '.khllhlrrrrrrrrrrrk.',
      '..kkkkkkkkkkkkkkkk..',
      '...lbk........klb...',
      '...lbk........klb...',
      '...bb..........bb...',
    ],
    -9,
    -6,
    timber,
  )
  for (let i = 0; i < 3; i++) {
    const dy = i * 3 - 5
    rect(g, timber.k, -18, dy, 12, 4)
    rect(g, timber.r, -17, dy + 1, 10, 2)
    rect(g, timber.h, -17, dy + 1, 2, 2)
  }
  rect(g, timber.b, 3, -12, 2, 9)
  rect(g, timber.g, 2, -12, 6, 4)
}

export function lamp(g: Brush, lit: boolean) {
  oval(g, shade, -1, 0, 6, 2)
  rect(g, timber.k, -1, -17, 2, 18)
  rect(g, timber.l, -1, -14, 1, 12)
  rect(g, timber.k, -3, -17, 6, 7)
  rect(g, timber.r, -2, -18, 4, 1)
  rect(g, lit ? '#ffc148' : '#665767', -2, -16, 4, 5)
  if (lit) {
    rect(g, '#fff7ad', -1, -15, 2, 3)
    oval(g, '#ffe1863b', 0, -14, 7, 7)
  }
}

// Neutral head wraps and carried loads, at half the scale of a soldier.
// A single sheet also holds stove smoke and the quiet homecoming glint.
export function activityAtlas() {
  const tile = 24,
    g = canvas(tile * frame.count, tile)
  for (const i of [0, 1, 2, 3, 6, 7, 8, 9]) {
    g.save()
    g.translate(tile * i + 12, 19)
    oval(g, shade, -1, 0, 5, 2)
    const walking = i % 2
    const running = i >= frame.retreat && i < frame.return
    const returning = i >= frame.return
    rect(g, timber.k, walking ? -2 : running ? -5 : -3, -2, 2, 3)
    rect(g, timber.k, walking ? 1 : running ? 3 : 2, -2, 2, 3)
    stamp(
      g,
      [
        '..bbbb...',
        '.lyyyyb..',
        'bhhhhhhbb',
        '.brllkb..',
        '..bllb...',
        '.bkkkbb..',
        '.brllrb..',
        '.brrlrb..',
        '.bbrrbb..',
        '..bbbb...',
      ],
      running ? -3 : -4,
      -11 - walking,
      { ...timber, r: i < 2 ? '#c48c54' : '#58827b', y: running ? '#d17b46' : timber.y },
    )
    if (running) {
      // Gathered bundle and a scarf trailing towards the worksite.
      stamp(g, ['........kkk..', '......krrhrk.', 'rhhrrrkrhhrk.', '..rrb..kbbk..'], -8, -7 - walking, timber)
      rect(g, timber.k, 3, -6, 2, 3)
      rect(g, timber.h, 4, -6, 2, 2)
    } else if (returning) {
      // Returning workers carry a lamp until the street reopens.
      rect(g, timber.k, 2, -7 - walking, 5, 2)
      rect(g, timber.k, 5, -8 - walking, 1, 5)
      rect(g, timber.k, 3, -5 - walking, 5, 6)
      rect(g, '#ffaf22', 4, -4 - walking, 3, 4)
      rect(g, timber.w, 4, -4 - walking, 2, 3)
      oval(g, '#ffdf6f47', 5, -3 - walking, 6, 5)
    } else if (i < 2) {
      stamp(
        g,
        ['kkkkkkkkkkkkkkk', 'khlrrrrrrrrllbk', 'khbrrbbrrbbrrbk', 'kkklkkkkkkklkkk'],
        -7,
        -6 - walking,
        timber,
      )
    } else {
      stamp(g, ['..uk.', 'ufyyb', 'klrlk', 'krrrk', '.kkk.'], 1, -7 - walking, timber)
    }
    g.restore()
  }
  oval(g, '#66515677', tile * 4 + 12, 17, 5, 3)
  oval(g, '#fffaf1dd', tile * 4 + 12, 16, 5, 3)
  oval(g, '#fffaf1cd', tile * 4 + 15, 13, 4, 3)
  stamp(
    g,
    [
      '....b....',
      '...bwb...',
      '...bwb...',
      '.bbhwhbb.',
      'bwwwwwwwb',
      '.bbhwhbb.',
      '...bwb...',
      '...bwb...',
      '....b....',
    ],
    tile * 5 + 8,
    12,
    { b: '#745322', h: '#ffce53', w: '#fffced' },
  )
  wayfinding(g, tile)
  const base = Texture.from(g.canvas)
  base.source.scaleMode = 'nearest'
  return Array.from(
    { length: frame.count },
    (_, i) => new Texture({ source: base.source, frame: new Rectangle(i * tile, 0, tile, tile) }),
  )
}
